using System;
using System.Threading;
using Windows.Foundation;
using Windows.Devices.Sms;

namespace MaraSms {
    public sealed class WindowsSms : IDisposable {
        readonly SmsDevice2 device;
        public WindowsSms() { device = SmsDevice2.GetDefault(); }
        public string Check() {
            var status = device.DeviceStatus;
            if (status != SmsDeviceStatus.Ready)
                throw new InvalidOperationException("Windows SMS modem is not ready: " + status + ".");
            return "Windows SMS modem is ready.";
        }
        public bool Send(string phone, string body) {
            Check();
            var message = new SmsTextMessage2();
            message.To = phone;
            message.Body = body;
            message.Encoding = SmsEncoding.Optimal;
            var operation = device.SendMessageAndGetResultAsync(message);
            var deadline = DateTime.UtcNow.AddSeconds(120);
            while (operation.Status == AsyncStatus.Started) {
                if (DateTime.UtcNow > deadline)
                    throw new TimeoutException("Windows has not confirmed submission. Review before retrying.");
                Thread.Sleep(100);
            }
            var result = operation.GetResults();
            if (result.IsSuccessful) return true;
            throw new InvalidOperationException("Windows rejected SMS: " + result.ModemErrorCode +
                " (network " + result.NetworkCauseCode + ").");
        }
        public void Dispose() { }
    }
}
