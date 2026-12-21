using System;
using System.Collections.Generic;
using System.IO.Ports;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

namespace MaraSms {
    public sealed class Packet {
        public string Hex;
        public int Length;
    }
    public static class Pdu {
        const string Alphabet = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ\u001bÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
        static readonly Dictionary<char,int> Extension = new Dictionary<char,int> {
            {'\f',10},{'^',20},{'{',40},{'}',41},{'\\',47},{'[',60},{'~',61},{']',62},{'|',64},{'€',101}
        };
        static List<int> Septets(string text) {
            var result = new List<int>();
            foreach(char c in text) {
                int n=Alphabet.IndexOf(c), x;
                if(n>=0 && n!=27) result.Add(n);
                else if(Extension.TryGetValue(c,out x)) { result.Add(27); result.Add(x); }
                else return null;
            }
            return result;
        }
        static byte[] Pack(List<int> septets, byte[] header) {
            int start=((header.Length*8+6)/7)*7;
            byte[] output=new byte[(start+septets.Count*7+7)/8];
            Array.Copy(header,output,header.Length);
            for(int i=0;i<septets.Count;i++) for(int b=0;b<7;b++)
                if((septets[i] & (1<<b))!=0) { int bit=start+i*7+b; output[bit/8]|=(byte)(1<<(bit%8)); }
            return output;
        }
        static byte[] Address(string digits) {
            byte[] data=new byte[(digits.Length+1)/2];
            for(int i=0;i<data.Length;i++) {
                int low=digits[2*i]-'0', high=2*i+1<digits.Length ? digits[2*i+1]-'0' : 15;
                data[i]=(byte)(low | (high<<4));
            }
            return data;
        }
        public static List<Packet> Encode(string phone,string message) {
            if(!System.Text.RegularExpressions.Regex.IsMatch(phone,@"^\+[1-9][0-9]{7,14}$")) throw new ArgumentException("Invalid international phone number.");
            if(String.IsNullOrWhiteSpace(message) || message.Length>480) throw new ArgumentException("Invalid message length.");
            if(message.Any(c=>Char.IsSurrogate(c))) throw new ArgumentException("Emoji and supplementary characters are not supported by this modem companion. Use plain text.");
            var gsm=Septets(message); bool isGsm=gsm!=null;
            var chunks=new List<string>();
            if(isGsm) {
                int limit=gsm.Count<=160 ? 160 : 153, count=0; var sb=new StringBuilder();
                foreach(char c in message) {
                    int size=Extension.ContainsKey(c) ? 2 : 1;
                    if(count+size>limit) { chunks.Add(sb.ToString()); sb.Clear(); count=0; }
                    sb.Append(c); count+=size;
                }
                if(sb.Length>0) chunks.Add(sb.ToString());
            } else {
                int limit=message.Length<=70 ? 70 : 67;
                for(int i=0;i<message.Length;i+=limit) chunks.Add(message.Substring(i,Math.Min(limit,message.Length-i)));
            }
            if(chunks.Count>10) throw new ArgumentException("Message has too many SMS segments.");
            byte[] random=new byte[1]; using(var rng=RandomNumberGenerator.Create()) rng.GetBytes(random);
            var packets=new List<Packet>(); string digits=phone.Substring(1);
            for(int i=0;i<chunks.Count;i++) {
                byte[] header=chunks.Count>1 ? new byte[]{5,0,3,random[0],(byte)chunks.Count,(byte)(i+1)} : new byte[0];
                byte[] data; int udl;
                if(isGsm) {
                    var chars=Septets(chunks[i]); data=Pack(chars,header); udl=(header.Length*8+6)/7+chars.Count;
                } else {
                    byte[] body=Encoding.BigEndianUnicode.GetBytes(chunks[i]); data=header.Concat(body).ToArray(); udl=data.Length;
                }
                var tp=new List<byte>{(byte)(header.Length>0 ? 0x41 : 0x01),0,(byte)digits.Length,0x91};
                tp.AddRange(Address(digits)); tp.Add(0); tp.Add((byte)(isGsm ? 0 : 8)); tp.Add((byte)udl); tp.AddRange(data);
                packets.Add(new Packet { Hex="00"+BitConverter.ToString(tp.ToArray()).Replace("-",""), Length=tp.Count });
            }
            return packets;
        }
        public static void Test() {
            if(BitConverter.ToString(Pack(Septets("hello"),new byte[0])).Replace("-","")!="E8329BFD06") throw new Exception("GSM packing failed");
            var one=Encode("+254712345678","hello");
            if(one.Count!=1 || one[0].Hex!="0001000C91527421436587000005E8329BFD06") throw new Exception("PDU test failed: "+one[0].Hex);
            if(Encode("+254712345678",new string('A',161)).Count!=2 || Encode("+254712345678",new string('界',71)).Count!=2)
                throw new Exception("Multipart test failed");
        }
    }
    public sealed class Modem : IDisposable {
        readonly SerialPort port;
        public Modem(string name) {
            port=new SerialPort(name,115200,Parity.None,8,StopBits.One);
            port.ReadTimeout=500; port.WriteTimeout=5000; port.DtrEnable=true;
            port.Open();
        }
        string ReadUntil(Func<string,bool> done,int timeout) {
            var b=new StringBuilder(); var until=DateTime.UtcNow.AddMilliseconds(timeout);
            while(DateTime.UtcNow<until) {
                try { b.Append((char)port.ReadChar()); } catch(TimeoutException) { }
                string s=b.ToString(); if(done(s)) return s;
                if(b.Length>16000) throw new IOExceptionLike("Unexpected modem response.");
            }
            throw new TimeoutException("Modem did not respond in time.");
        }
        static bool Terminal(string s) {
            return s.Contains("\r\nOK\r\n") || s.Contains("\r\nERROR\r\n") || s.Contains("+CME ERROR:") || s.Contains("+CMS ERROR:");
        }
        public string Command(string command) {
            port.DiscardInBuffer(); port.Write(command+"\r");
            string response=ReadUntil(Terminal,10000);
            if(response.Contains("ERROR")) throw new InvalidOperationException(command+" was rejected by the modem.");
            return response;
        }
        public string Check() {
            Command("AT");
            string pin=Command("AT+CPIN?");
            if(!pin.Contains("+CPIN: READY")) throw new InvalidOperationException("SIM is not ready. Check the SIM and any PIN on the modem.");
            string mode=Command("AT+CMGF=?");
            if(!mode.Contains("+CMGF:") || !mode.Contains("0")) throw new InvalidOperationException("PDU SMS mode is unavailable.");
            return "Modem responded, SIM ready and PDU mode advertised. Sending still requires a real test.";
        }
        // A timeout after Ctrl-Z is uncertain. Never automatically retry a submitted segment.
        public bool Send(Packet packet) {
            port.DiscardInBuffer(); port.Write("AT+CMGS="+packet.Length+"\r");
            string prompt=ReadUntil(s=>s.Contains(">") || s.Contains("ERROR"),15000);
            if(!prompt.Contains(">")) return false;
            port.Write(packet.Hex+"\x1A");
            string result=ReadUntil(Terminal,90000);
            if(result.Contains("+CMGS:") && result.Contains("\r\nOK\r\n")) return true; throw new IOExceptionLike("Modem did not confirm submission.");
        }
        public void Dispose() { if(port.IsOpen) port.Close(); port.Dispose(); }
        class IOExceptionLike : Exception { public IOExceptionLike(string s):base(s){} }
    }
}
