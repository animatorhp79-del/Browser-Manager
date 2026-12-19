import { execFile } from 'node:child_process'

// Cửa sổ của profile gốc (S21, REVIEW D20). Mọi profile gốc của một trình duyệt chung một tiến
// trình, nhưng Chromium gắn cho từng cửa sổ một AppUserModelID có tên thư mục profile
// (vd Chrome.UserData.Profile4) để Windows gộp nhóm trên taskbar → phân biệt được, kể cả ẩn danh.

/** C# nhúng trong PowerShell, không file nhị phân kèm app. List: "hwnd|AppUserModelID". */
const WINDOW_TYPE = `
using System;using System.Text;using System.Collections.Generic;using System.Runtime.InteropServices;
public static class BmWin{
delegate bool EnumFn(IntPtr h,IntPtr l);
[DllImport("user32.dll")]static extern bool EnumWindows(EnumFn f,IntPtr l);
[DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder s,int n);
[DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);
[DllImport("user32.dll")]static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);
[StructLayout(LayoutKind.Sequential,Pack=4)]public struct Key{public Guid g;public uint id;}
[StructLayout(LayoutKind.Explicit)]public struct Var{[FieldOffset(0)]public ushort vt;[FieldOffset(8)]public IntPtr p;[FieldOffset(16)]public IntPtr q;}
[ComImport,Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface Store{void GetCount(out uint c);void GetAt(uint i,out Key k);void GetValue(ref Key k,out Var v);void SetValue(ref Key k,ref Var v);void Commit();}
[DllImport("shell32.dll")]static extern int SHGetPropertyStoreForWindow(IntPtr h,ref Guid r,[MarshalAs(UnmanagedType.Interface)]out Store s);
[DllImport("ole32.dll")]static extern int PropVariantClear(ref Var v);
static string AppId(IntPtr h){
var r=new Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99");Store s;
if(SHGetPropertyStoreForWindow(h,ref r,out s)!=0)return null;
var k=new Key{g=new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"),id=5};Var v;s.GetValue(ref k,out v);
var t=v.vt==31?Marshal.PtrToStringUni(v.p):null;PropVariantClear(ref v);Marshal.ReleaseComObject(s);return t;}
public static string[] List(uint pid){
var o=new List<string>();
EnumWindows((h,l)=>{uint p;GetWindowThreadProcessId(h,out p);
if(p!=pid||!IsWindowVisible(h))return true;
var c=new StringBuilder(64);GetClassName(h,c,64);if(c.ToString()!="Chrome_WidgetWin_1")return true;
try{var a=AppId(h);if(!String.IsNullOrEmpty(a))o.Add(h.ToInt64()+"|"+a);}catch(Exception){}
return true;},IntPtr.Zero);
return o.ToArray();}
static bool Alive(uint pid,long h){uint p;GetWindowThreadProcessId(new IntPtr(h),out p);return p==pid&&IsWindowVisible(new IntPtr(h));}
public static int Close(uint pid,long[] hs,int waitMs){
foreach(var h in hs)if(Alive(pid,h))PostMessage(new IntPtr(h),16,IntPtr.Zero,IntPtr.Zero);
var end=DateTime.UtcNow.AddMilliseconds(waitMs);
while(true){int n=0;foreach(var h in hs)if(Alive(pid,h))n++;
if(n==0||DateTime.UtcNow>end)return n;System.Threading.Thread.Sleep(100);}}
}`.replace(/\s*\n\s*/g, ' ')

/** Câu PowerShell nạp [BmWin]. Nguồn C# không có dấu nháy đơn nên đặt thẳng trong '...'. */
export const ADD_WINDOW_TYPE = `Add-Type -TypeDefinition '${WINDOW_TYPE}'`

const CLOSE_WAIT_MS = 5000

/**
 * Gửi WM_CLOSE (như bấm nút X) tới đúng các cửa sổ này rồi chờ chúng biến mất. KHÔNG kill: tiến
 * trình còn chứa các profile gốc khác. Trả số cửa sổ còn lại (trình duyệt đang hỏi xác nhận).
 */
export function closeWindows(pid: number, handles: number[]): Promise<number> {
  if (![pid, ...handles].every((n) => Number.isSafeInteger(n) && n > 0)) {
    return Promise.reject(new Error('pid/handle cửa sổ không hợp lệ'))
  }
  const script = `${ADD_WINDOW_TYPE}; [BmWin]::Close(${pid},[long[]]@(${handles.join(',')}),${CLOSE_WAIT_MS})`
  return new Promise((resolvePromise, rejectPromise) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, timeout: CLOSE_WAIT_MS + 5000 },
      (err, stdout) => {
        const left = stdout.trim() === '' ? NaN : Number(stdout.trim())
        // Không kèm err gốc: message của execFile chứa cả script.
        if (err || !Number.isInteger(left)) {
          rejectPromise(new Error(`PowerShell đóng cửa sổ lỗi (mã ${String(err?.code ?? 0)})`))
        } else resolvePromise(left)
      }
    )
  })
}
