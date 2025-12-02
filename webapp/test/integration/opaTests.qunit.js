/* global QUnit */
QUnit.config.autostart = false;

sap.ui.require(["paddleocr/test/integration/AllJourneys"
], function () {
	QUnit.start();
});
