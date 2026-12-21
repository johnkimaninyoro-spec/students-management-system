using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.IO.Ports;
using System.Threading;
using System.Windows.Forms;
namespace MaraSms {
    public sealed class MainForm : Form {
        readonly Cloud cloud=new Cloud();
        readonly string device=LocalState.DeviceId();
        readonly TextBox email=new TextBox(), password=new TextBox(), preview=new TextBox();
        readonly ComboBox ports=new ComboBox(), transport=new ComboBox();
        readonly Button login=new Button(), logout=new Button(), check=new Button(), refresh=new Button(), send=new Button(), stop=new Button(), cancel=new Button(), modemCheck=new Button();
        readonly Label status=new Label(), modemStatus=new Label();
        Dictionary<string,object> batch;
        volatile bool busy, stopping;
        bool signedIn, modemReady;
        string checkedPort;
        public MainForm() {
            Text="Mara SMS Companion — Windows"; Width=650; Height=620; MinimumSize=new Size(580,540);
            StartPosition=FormStartPosition.CenterScreen; Font=new Font("Segoe UI",10);
            var panel=new FlowLayoutPanel { Dock=DockStyle.Fill, FlowDirection=FlowDirection.TopDown, WrapContents=false, AutoScroll=true, Padding=new Padding(18) };
            Controls.Add(panel);
            Action<string,int> label=(s,size)=>panel.Controls.Add(new Label { Text=s, AutoSize=true, Font=new Font("Segoe UI",size), Margin=new Padding(3,8,3,4) });
            Action<Control> add=c=>panel.Controls.Add(c);
            Action<Button,string,EventHandler> button=(b,t,h)=>{ b.Text=t; b.AutoSize=true; b.Click+=h; add(b); };
            label("Mara SMS Companion",20);
            label("Send school SMS batches through Windows Cellular or a compatible USB modem.",10);
            label("School account",12);
            label("Email",9); email.Width=420; email.PlaceholderTextCompat("School login email"); add(email);
            label("Password",9); password.Width=420; password.UseSystemPasswordChar=true; add(password);
            button(login,"Sign in",(s,e)=>SignIn());
            button(logout,"Sign out",(s,e)=>{ if(busy)return; cloud.SignOut(); signedIn=false; batch=null; password.Clear(); status.Text="Signed out."; UpdateButtons(); });
            label("SMS connection",12);
            transport.Width=330; transport.DropDownStyle=ComboBoxStyle.DropDownList;
            transport.Items.Add("Windows cellular / built-in SIM"); transport.Items.Add("USB modem / COM port");
            transport.SelectedIndex=0; add(transport);
            transport.SelectedIndexChanged+=(s,e)=>{modemReady=false; checkedPort=null; UpdateButtons(); modemStatus.Text="Check the selected connection.";};
            ports.Width=180; ports.DropDownStyle=ComboBoxStyle.DropDownList; add(ports);
            ports.SelectedIndexChanged+=(s,e)=>{modemReady=false; checkedPort=null; modemStatus.Text="Select the modem's AT command port, then check it."; UpdateButtons();};
            button(refresh,"Refresh COM ports",(s,e)=>RefreshPorts());
            button(modemCheck,"Check modem (no SMS)",(s,e)=>CheckModem());
            modemStatus.AutoSize=true; modemStatus.MaximumSize=new Size(550,0); add(modemStatus);
            label("School batch",12);
            status.AutoSize=true; status.MaximumSize=new Size(550,0); add(status);
            preview.Multiline=true; preview.ReadOnly=true; preview.ScrollBars=ScrollBars.Vertical; preview.Width=530; preview.Height=85; add(preview);
            button(check,"Check for batch",(s,e)=>CheckBatch());
            button(send,"Review and send batch",(s,e)=>ConfirmSend());
            button(cancel,"Cancel remaining batch",(s,e)=>CancelBatch());
            button(stop,"Stop after current recipient",(s,e)=>{stopping=true; stop.Enabled=false; status.Text="Stopping after the current recipient…";});
            label("SMS charges apply per segment. Keep this window open while sending. Uncertain attempts are never automatically retried.",9);
            RefreshPorts(); UpdateButtons(); status.Text="Sign in with an approved admin or finance account.";
            FormClosing+=(s,e)=>{if(busy){e.Cancel=true; MessageBox.Show("Stop or wait for the current operation before closing.");}};
        }
        void RefreshPorts() {
            if(busy)return;
            string old=Convert.ToString(ports.SelectedItem);
            ports.Items.Clear(); foreach(string p in SerialPort.GetPortNames()) ports.Items.Add(p);
            if(ports.Items.Contains(old)) ports.SelectedItem=old;
            modemReady=false; checkedPort=null;
            modemStatus.Text=transport.SelectedIndex==0 ? "Check Windows cellular SMS without sending a message." :
                (ports.Items.Count==0 ? "No COM ports detected. Connect the USB modem and refresh." : "Choose the modem's AT command port from Device Manager.");
            UpdateButtons();
        }
        void UpdateButtons() {
            login.Enabled=!busy && !signedIn; logout.Enabled=!busy && signedIn;
            email.Enabled=password.Enabled=!busy && !signedIn;
            transport.Enabled=modemCheck.Enabled=!busy;
            ports.Enabled=refresh.Enabled=!busy && transport.SelectedIndex==1;
            check.Enabled=!busy && signedIn;
            string phase=Json.Str(batch,"status");
            bool available=phase=="queued" || (phase=="processing" && Json.Str(batch,"claim")==device);
            send.Enabled=!busy && signedIn && modemReady && available;
            cancel.Enabled=!busy && signedIn && phase=="processing" && Json.Str(batch,"claim")==device;
            stop.Enabled=busy && sending && !stopping;
        }
        volatile bool sending;
        void Work(Action action) {
            if(busy)return; busy=true; UpdateButtons();
            ThreadPool.QueueUserWorkItem(_=>{
                string error=null; try {action();} catch(Exception ex){error=ex.Message;}
                BeginInvoke((Action)(()=>{busy=false; sending=false; if(error!=null) status.Text=error; UpdateButtons();}));
            });
        }
        void Ui(Action action) { if(!IsDisposed) BeginInvoke(action); }
        void SignIn() {
            string e=email.Text.Trim(), p=password.Text;
            if(e.Length==0 || p.Length==0) {status.Text="Enter your school email and password.";return;}
            status.Text="Signing in…";
            Work(()=>{try {cloud.SignIn(e,p);} catch {cloud.SignOut();throw;}
                Ui(()=>{signedIn=true; password.Clear(); status.Text="Signed in. Check for a batch.";});});
        }
        void CheckModem() {
            bool windows=transport.SelectedIndex==0;
            if(windows) {
                modemReady=false; status.Text="Checking Windows cellular SMS…";
                Work(()=>{using(var m=new WindowsSms()) {
                    string result=m.Check();
                    Ui(()=>{modemReady=true; checkedPort="windows"; modemStatus.Text=result; status.Text="Modem check complete.";});
                }}); return;
            }
            string port=Convert.ToString(ports.SelectedItem);
            if(String.IsNullOrEmpty(port)) {modemStatus.Text="Choose the modem's AT command port first.";return;}
            if(MessageBox.Show("Check "+port+"? Only select a port you have identified as the USB modem's AT port.",
                "Check modem",MessageBoxButtons.OKCancel,MessageBoxIcon.Information)!=DialogResult.OK)return;
            modemReady=false; status.Text="Checking modem…";
            Work(()=>{using(var m=new Modem(port)) {
                string result=m.Check();
                Ui(()=>{modemReady=true; checkedPort=port; modemStatus.Text=result; status.Text="Modem check complete.";});
            }});
        }
        void ShowBatch(Dictionary<string,object> b) {
            batch=b; string phase=Json.Str(b,"status");
            status.Text=b==null ? "No batch queued." : "Batch "+phase+" · "+Json.Num(b,"sent")+" sent · "+Json.Num(b,"failed")+" failed · "+Json.Num(b,"unknown")+" uncertain · "+Json.Num(b,"total")+" total.";
            if(phase=="processing" && Json.Str(b,"claim")!=device) status.Text+=" Claimed by another device.";
            preview.Text=Json.Str(b,"message"); UpdateButtons();
        }
        void CheckBatch() {
            status.Text="Checking the school queue…";
            Work(()=>{var b=cloud.Get("smsBatches/"+cloud.Uid); Ui(()=>ShowBatch(b));});
        }
        void ConfirmSend() {
            if(batch==null || !modemReady)return;
            string msg=Json.Num(batch,"total")+" recipients\n\n"+Json.Str(batch,"message")+
                "\n\nThis uses the SIM in the selected modem. SMS charges apply per segment. Send this batch?";
            if(MessageBox.Show(msg,"Confirm SMS batch",MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
            string port=checkedPort, id=Json.Str(batch,"batchId");
            stopping=false; sending=true; status.Text="Preparing batch…";
            Work(()=>{
                if(port=="windows") {
                    using(var m=new WindowsSms()) { m.Check(); Process(null,m,id); }
                } else {
                    using(var m=new Modem(port)) { m.Check(); m.Command("AT+CMGF=0"); Process(m,null,id); }
                }
            });
        }
        void CancelBatch() {
            if(batch==null || Json.Str(batch,"status")!="processing" || Json.Str(batch,"claim")!=device)return;
            if(MessageBox.Show("Cancel the remaining messages? Already submitted messages cannot be recalled.","Cancel batch",MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
            string id=Json.Str(batch,"batchId");
            Work(()=>{
                var b=cloud.Get("smsBatches/"+cloud.Uid);
                if(Json.Str(b,"batchId")!=id || Json.Str(b,"status")!="processing" || Json.Str(b,"claim")!=device)
                    throw new IOException("Batch changed. Check again.");
                string saved=LocalState.Read(cloud.Uid+"_"+id);
                if(saved==null) throw new IOException("Local progress is missing. Review the batch before cancelling.");
                var state=Json.Serializer.Deserialize<Dictionary<string,object>>(saved);
                if(Json.Str(state,"pending").Equals("True",StringComparison.OrdinalIgnoreCase)) {
                    state["unknown"]=Json.Num(state,"unknown")+1; state["next"]=Json.Num(state,"next")+1; state["pending"]=false;
                    LocalState.Write(cloud.Uid+"_"+id,Json.Serializer.Serialize(state));
                }
                var changes=Counts(state,"cancelled",device); changes["phones"]=new object[0]; changes["message"]="";
                cloud.Patch(changes,Json.Str(b,"_updateTime"));
                Ui(()=>{batch=null; preview.Clear(); status.Text="Batch cancelled. Check for batch to refresh.";});
            });
        }
        static Dictionary<string,object> Counts(Dictionary<string,object> state,string phase,string device) {
            return Json.Obj("status",phase,"claim",device,"sent",Json.Num(state,"sent"),"failed",Json.Num(state,"failed"),"unknown",Json.Num(state,"unknown"));
        }
        void Process(Modem modem,WindowsSms windows,string expectedId) {
            var b=cloud.Get("smsBatches/"+cloud.Uid);
            if(Json.Str(b,"batchId")!=expectedId) throw new IOException("The queued batch changed. Check it again.");
            string phase=Json.Str(b,"status"), message=Json.Str(b,"message");
            object[] phones=b["phones"] as object[];
            if(phones==null || phones.Length==0 || phones.Length>100) throw new IOException("Invalid batch.");
            var packets=new List<List<Packet>>(); var unique=new HashSet<string>();
            foreach(object p in phones) {
                string phone=Convert.ToString(p);
                if(!unique.Add(phone))throw new IOException("Duplicate phone number.");
                packets.Add(Pdu.Encode(phone,message));
            }
            string key=cloud.Uid+"_"+expectedId;
            string stored=LocalState.Read(key);
            var state=stored==null ? Json.Obj("next",0,"sent",0,"failed",0,"unknown",0,"pending",false) :
                Json.Serializer.Deserialize<Dictionary<string,object>>(stored);
            if(phase=="queued") {
                LocalState.Write(key,Json.Serializer.Serialize(state));
                cloud.Patch(Json.Obj("status","processing","claim",device),Json.Str(b,"_updateTime"));
            } else if(phase!="processing" || Json.Str(b,"claim")!=device || stored==null)
                throw new IOException("Batch unavailable or local progress missing. Do not resend it.");
            if(Json.Str(state,"pending")=="True" || Json.Str(state,"pending")=="true") {
                state["unknown"]=Json.Num(state,"unknown")+1; state["next"]=Json.Num(state,"next")+1; state["pending"]=false;
                LocalState.Write(key,Json.Serializer.Serialize(state));
            }
            cloud.Patch(Counts(state,"processing",device),null);
            while(Json.Num(state,"next")<phones.Length) {
                if(stopping) { Finish(state,key,"cancelled"); return; }
                int i=Json.Num(state,"next"), accepted=0; string result="sent";
                if(windows!=null) {
                    state["pending"]=true; LocalState.Write(key,Json.Serializer.Serialize(state));
                    try { windows.Send(Convert.ToString(phones[i]),message); }
                    catch { result="unknown"; }
                } else foreach(var packet in packets[i]) {
                    state["pending"]=true; LocalState.Write(key,Json.Serializer.Serialize(state));
                    try {
                        if(!modem.Send(packet)) { result=accepted>0 ? "unknown" : "failed"; break; }
                        accepted++;
                    } catch { result="unknown"; break; }
                    // A crash between segments leaves this recipient uncertain.
                    LocalState.Write(key,Json.Serializer.Serialize(state));
                    Thread.Sleep(3500);
                }
                state[result]=Json.Num(state,result)+1; state["next"]=i+1; state["pending"]=false;
                LocalState.Write(key,Json.Serializer.Serialize(state));
                cloud.Patch(Counts(state,"processing",device),null);
                if(result!="sent") { Ui(()=>{modemReady=false; modemStatus.Text="Check the modem again before continuing."; status.Text="Batch paused after a failed or uncertain submission. Check the modem and review progress."; UpdateButtons();}); return; }
                int n=i+1; Ui(()=>status.Text=n+" of "+phones.Length+" recipients processed.");
                Thread.Sleep(3500);
            }
            Finish(state,key,"completed");
        }
        void Finish(Dictionary<string,object> state,string key,string phase) {
            var changes=Counts(state,phase,device); changes["phones"]=new object[0]; changes["message"]="";
            cloud.Patch(changes,null);
            Ui(()=>{batch=null; preview.Clear(); status.Text="Batch "+phase+". Check for batch to refresh the summary.";});
        }
    }
    static class Hint {
        // PlaceholderText is unavailable on older .NET Framework versions.
        public static void PlaceholderTextCompat(this TextBox box,string hint) { box.AccessibleName=hint; }
    }
    static class Program {
        [STAThread] static void Main(string[] args) {
            if(args.Length>0 && args[0]=="--self-test") { Pdu.Test(); Console.WriteLine("PDU tests passed."); return; }
            bool created; using(var mutex=new Mutex(true,@"Local\MaraSmsCompanion",out created)) {
                if(!created) { MessageBox.Show("The companion is already open.");return; }
                Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new MainForm());
            }
        }
    }
}
