sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/core/BusyIndicator",
    "sap/m/Dialog",
    "sap/ui/core/HTML",
    "sap/m/Button"
], function (Controller, MessageToast, MessageBox, BusyIndicator, Dialog, HTML, Button) {
    "use strict";

    return Controller.extend("paddleocr.controller.View1", {
        API_URL: "https://container-ocr-api-1.onrender.com",

        onInit: function () {
            console.log("🚀 Controller initialized");
            console.log("📡 API URL:", this.API_URL);

            var that = this;
            setTimeout(function () {
                var fileInput = document.getElementById('fileUploader');
                if (fileInput) {
                    fileInput.addEventListener('change', function (event) {
                        that._handleFileSelect(event);
                    });
                    console.log("✅ File input listener attached");
                } else {
                    console.error("❌ File input not found");
                }
            }, 1000);
        },

        onTakePhoto: function () {
            console.log("📷 Take Photo clicked");

            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                MessageBox.information("Camera not supported in this browser");
                return;
            }

            var that = this;
            var videoHtml = "<div style='display:flex; flex-direction:column; align-items:center;'>" +
                "<video id='cameraPreview' autoplay playsinline style='width:100%; max-width:640px; border-radius:8px;'></video>" +
                "</div>";

            var oDialog = new Dialog({
                title: "Camera Preview",
                draggable: true,
                content: [new HTML({ content: videoHtml })],
                beginButton: new Button({
                    text: "Capture",
                    press: function () {
                        var oVideo = document.getElementById("cameraPreview");
                        if (oVideo) {
                            var oCanvas = document.createElement("canvas");
                            oCanvas.width = oVideo.videoWidth;
                            oCanvas.height = oVideo.videoHeight;
                            var ctx = oCanvas.getContext("2d");
                            ctx.drawImage(oVideo, 0, 0, oCanvas.width, oCanvas.height);

                            if (oVideo.srcObject) {
                                oVideo.srcObject.getTracks().forEach(function (track) {
                                    track.stop();
                                });
                            }
                            oDialog.close();
                            that._processCanvas(oCanvas);
                        }
                    }
                }),
                endButton: new Button({
                    text: "Close",
                    press: function () {
                        var oVideo = document.getElementById("cameraPreview");
                        if (oVideo && oVideo.srcObject) {
                            oVideo.srcObject.getTracks().forEach(function (track) {
                                track.stop();
                            });
                        }
                        oDialog.close();
                    }
                })
            });

            oDialog.open();

            navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
                .then(function (stream) {
                    var oVideo = document.getElementById("cameraPreview");
                    if (oVideo) {
                        oVideo.srcObject = stream;
                        console.log("📹 Camera started");
                    }
                })
                .catch(function (error) {
                    MessageBox.error("Camera error: " + error.message);
                    oDialog.close();
                });
        },

        onUploadImage: function () {
            console.log("📤 Upload clicked");
            var fileInput = document.getElementById('fileUploader');
            if (fileInput) {
                fileInput.click();
            } else {
                MessageToast.show("File uploader not ready");
            }
        },

        _handleFileSelect: function (event) {
            var file = event.target.files[0];
            var that = this;

            if (!file) {
                console.log("⚠️ No file selected");
                return;
            }

            console.log("📂 File:", file.name, file.type);

            if (!file.type.startsWith('image/')) {
                MessageBox.error("Please select a valid image file");
                return;
            }

            if (file.size > 10 * 1024 * 1024) {
                MessageBox.error("Image too large (max 10MB)");
                return;
            }

            BusyIndicator.show(0);
            MessageToast.show("Loading image...");

            var reader = new FileReader();

            reader.onload = function (e) {
                var img = new Image();

                img.onload = function () {
                    console.log("✅ Image loaded:", img.width, "x", img.height);

                    var canvas = document.createElement('canvas');
                    canvas.width = img.width;
                    canvas.height = img.height;
                    var ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0);

                    that._processCanvas(canvas);
                    event.target.value = '';
                };

                img.onerror = function () {
                    BusyIndicator.hide();
                    MessageBox.error("Failed to load image");
                };

                img.src = e.target.result;
            };

            reader.onerror = function () {
                BusyIndicator.hide();
                MessageBox.error("Failed to read file");
            };

            reader.readAsDataURL(file);
        },

        _processCanvas: function (canvas) {
            var that = this;

            BusyIndicator.show(0);
            MessageToast.show("Detecting containers...");

            var base64Image = canvas.toDataURL('image/jpeg', 0.9);

            console.log("🌐 Sending to API:", this.API_URL + "/api/ocr");

            fetch(this.API_URL + "/api/ocr", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ image: base64Image })
            })
                .then(function (response) {
                    console.log("📥 Response:", response.status);

                    if (!response.ok) {
                        throw new Error("HTTP " + response.status + ": " + response.statusText);
                    }

                    return response.json();
                })
                .then(function (data) {
                    console.log("📥 API Response:", data);
                    BusyIndicator.hide();

                    // 🔥 ALWAYS LOG CROP IMAGE IF PRESENT
                    if (data.crop_image) {
                        const imgUrl = "data:image/jpeg;base64," + data.crop_image;
                        console.log("🟩 CROPPED IMAGE BELOW (copy/paste in browser):");
                        console.log(imgUrl);
                    }

                    // 🔄 Convert API format to old UI5 format
                    const converted = {
                        success: data.success,
                        results: []
                    };

                    if (data.success && data.container_number) {
                        converted.results.push({
                            container_number: data.container_number,
                            confidence: data.confidence
                        });
                    }

                    that._displayResults(converted);

                })
                .catch(function (error) {
                    console.error("❌ Error:", error);
                    BusyIndicator.hide();
                    that._handleError(error);
                });
        },

        _displayResults: function (data) {
            var oTextArea = this.byId("resultArea");

            // NEW BACKEND FORMAT
            if (data.container_number) {
                let resultText =
                    "✅ CONTAINER NUMBER DETECTED\n\n" +
                    "Number: " + data.container_number + "\n" +
                    "Confidence: " + (data.confidence * 100).toFixed(1) + "%\n" +
                    "Time: " + new Date().toLocaleString();

                oTextArea.setValue(resultText);
                MessageToast.show("Container number found!");
                return;
            }

            // OLD FORMAT (results array)
            if (data.results && data.results.length > 0) {
                let sResult = "✅ CONTAINER NUMBER(S) DETECTED:\n\n";

                data.results.forEach(function (item, i) {
                    sResult += "📦 Container #" + (i + 1) + ":\n";
                    sResult += "   Number: " + item.container_number + "\n";
                    sResult += "   Confidence: " + (item.confidence * 100).toFixed(1) + "%\n\n";
                });

                oTextArea.setValue(sResult);
                MessageToast.show("Container number found!");
                return;
            }

            // FAILURE
            let failText =
                "❌ OCR / MODEL FAILED\n\n" +
                "Server responded but no container number found.";

            oTextArea.setValue(failText);
            MessageToast.show("Detection failed");
        },




        _handleError: function (oError) {
            var oTextArea = this.byId("resultArea");

            var sErrorMsg = "❌ ERROR PROCESSING IMAGE\n\n";
            sErrorMsg += "Error: " + oError.message + "\n\n";

            if (oError.message.indexOf("Failed to fetch") !== -1) {
                sErrorMsg += "⚠️ POSSIBLE CAUSES:\n";
                sErrorMsg += "• Backend service down\n";
                sErrorMsg += "• CORS not enabled\n";
                sErrorMsg += "• No internet\n\n";
                sErrorMsg += "API URL: " + this.API_URL;
            }

            oTextArea.setValue(sErrorMsg);
            MessageBox.error("Processing failed: " + oError.message);
        },

        onClearResults: function () {
            console.log("🗑️ Clearing");
            this.byId("resultArea").setValue("");

            var fileInput = document.getElementById('fileUploader');
            if (fileInput) {
                fileInput.value = "";
            }

            MessageToast.show("Cleared");
        }
    });
});