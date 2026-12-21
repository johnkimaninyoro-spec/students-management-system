using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;

namespace MaraSms {
    public static class Json {
        public static readonly JavaScriptSerializer Serializer=new JavaScriptSerializer { MaxJsonLength=2000000 };
        public static Dictionary<string,object> Obj(params object[] pairs) {
            var d=new Dictionary<string,object>();
            for(int i=0;i<pairs.Length;i+=2) d[(string)pairs[i]]=pairs[i+1];
            return d;
        }
        public static string Str(Dictionary<string,object> d,string k) { object v; return d!=null && d.TryGetValue(k,out v) && v!=null ? Convert.ToString(v) : ""; }
        public static int Num(Dictionary<string,object> d,string k) { int n; return Int32.TryParse(Str(d,k),out n) ? n : 0; }
    }
    public sealed class Cloud {
        const string Project="mara-christian-school";
        const string Key="AIzaSyDH5MhXMp5WCXLdBtsNaVz1bPs13DrOkFw";
        const string Docs="https://firestore.googleapis.com/v1/projects/"+Project+"/databases/(default)/documents";
        public string Uid { get; private set; }
        string token;
        Dictionary<string,object> Request(string url,string method,Dictionary<string,object> body,bool authenticated) {
            var req=(HttpWebRequest)WebRequest.Create(url); req.Method=method; req.Timeout=25000; req.ReadWriteTimeout=25000;
            if(authenticated) req.Headers[HttpRequestHeader.Authorization]="Bearer "+token;
            if(body!=null) {
                byte[] data=Encoding.UTF8.GetBytes(Json.Serializer.Serialize(body));
                req.ContentType="application/json"; req.ContentLength=data.Length;
                using(var stream=req.GetRequestStream()) stream.Write(data,0,data.Length);
            }
            try {
                using(var res=req.GetResponse()) using(var reader=new StreamReader(res.GetResponseStream()))
                    return Json.Serializer.Deserialize<Dictionary<string,object>>(reader.ReadToEnd());
            } catch(WebException ex) {
                var response=ex.Response as HttpWebResponse;
                if(response!=null) {
                    int code=(int)response.StatusCode; response.Dispose();
                    if(code==404 && method=="GET") return null;
                    throw new IOException("School service returned HTTP "+code+". Sign in again if your session expired.");
                }
                throw new IOException("Cannot reach the school service. Check the internet connection.");
            }
        }
        public void SignIn(string email,string password) {
            ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
            var res=Request("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key="+Key,"POST",
                Json.Obj("email",email,"password",password,"returnSecureToken",true),false);
            Uid=Json.Str(res,"localId"); token=Json.Str(res,"idToken");
            var profile=Get("users/"+Uid); string role=Json.Str(profile,"role"), approval=Json.Str(profile,"approvalStatus");
            if((role!="admin" && role!="finance") || approval=="pending" || approval=="rejected") {
                SignOut(); throw new IOException("An approved admin or finance account is required.");
            }
        }
        public void SignOut() { Uid=null; token=null; }
        static object Decode(Dictionary<string,object> v) {
            if(v.ContainsKey("stringValue")) return v["stringValue"];
            if(v.ContainsKey("integerValue")) return Int64.Parse(Convert.ToString(v["integerValue"]));
            if(v.ContainsKey("booleanValue")) return v["booleanValue"];
            if(v.ContainsKey("arrayValue")) {
                var a=(Dictionary<string,object>)v["arrayValue"]; object items;
                var result=new List<object>();
                if(a.TryGetValue("values",out items)) foreach(object item in (System.Collections.IEnumerable)items)
                    result.Add(Decode((Dictionary<string,object>)item));
                return result.ToArray();
            }
            return null;
        }
        public Dictionary<string,object> Get(string path) {
            var raw=Request(Docs+"/"+path,"GET",null,true); if(raw==null) return null;
            var result=Json.Obj(); object fields;
            if(raw.TryGetValue("fields",out fields))
                foreach(var item in (Dictionary<string,object>)fields) result[item.Key]=Decode((Dictionary<string,object>)item.Value);
            result["_updateTime"]=Json.Str(raw,"updateTime"); return result;
        }
        static object Encode(object v) {
            if(v is object[] || v is string[]) return Json.Obj("arrayValue",Json.Obj());
            if(v is int || v is long) return Json.Obj("integerValue",Convert.ToString(v));
            return Json.Obj("stringValue",Convert.ToString(v));
        }
        public void Patch(Dictionary<string,object> changes,string updateTime) {
            var fields=Json.Obj(); var paths=new List<string>();
            foreach(var item in changes) { fields[item.Key]=Encode(item.Value); paths.Add(item.Key); }
            var update=Json.Obj("name","projects/"+Project+"/databases/(default)/documents/smsBatches/"+Uid,"fields",fields);
            var write=Json.Obj("update",update,"updateMask",Json.Obj("fieldPaths",paths));
            if(updateTime!=null) write["currentDocument"]=Json.Obj("updateTime",updateTime);
            Request(Docs+":commit","POST",Json.Obj("writes",new object[]{write}),true);
        }
    }
    public static class LocalState {
        static readonly string Folder=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"MaraSmsCompanion");
        static readonly byte[] Entropy=Encoding.UTF8.GetBytes("MaraSmsCompanion-v1");
        static string FileName(string key) {
            if(!System.Text.RegularExpressions.Regex.IsMatch(key,@"^[a-zA-Z0-9_-]{1,180}$")) throw new IOException("Invalid local record key.");
            Directory.CreateDirectory(Folder); return Path.Combine(Folder,key+".dat");
        }
        public static string Read(string key) {
            string path=FileName(key); if(!File.Exists(path)) return null;
            return Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(path),Entropy,DataProtectionScope.CurrentUser));
        }
        public static void Write(string key,string value) {
            string path=FileName(key), temp=path+".tmp";
            byte[] data=ProtectedData.Protect(Encoding.UTF8.GetBytes(value),Entropy,DataProtectionScope.CurrentUser);
            File.WriteAllBytes(temp,data);
            if(File.Exists(path)) File.Replace(temp,path,null); else File.Move(temp,path);
        }
        public static string DeviceId() {
            string id=Read("device"); if(id==null) { id=Guid.NewGuid().ToString("D"); Write("device",id); } return id;
        }
    }
}
