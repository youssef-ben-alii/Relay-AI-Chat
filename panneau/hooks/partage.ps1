# Ouvre la fenêtre « Partager » de Windows avec le fichier joint. L'utilisateur choisit l'application et le destinataire ; rien ne part sans lui.
param([Parameter(Mandatory)][string]$Path, [int]$CloseAfter = 480, [ValidateSet('fr', 'en', 'es')][string]$Lang = 'fr')
$ErrorActionPreference = 'Stop'
$note, $button = @{
  fr = 'Ferme cette fenêtre une fois le fichier envoyé.', 'Choisir une application'
  en = 'Close this window once the file is sent.', 'Choose an app'
  es = 'Cierra esta ventana cuando se haya enviado el archivo.', 'Elegir una aplicación'
}[$Lang]
$net = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
$meta = "$env:WINDIR\System32\WinMetadata"
# Add-Type refuse les fichiers .winmd ; le compilateur, lui, les accepte.
$options = New-Object System.CodeDom.Compiler.CompilerParameters
$options.GenerateInMemory = $true
$options.ReferencedAssemblies.AddRange(@(
  'System.dll', 'System.Windows.Forms.dll', 'System.Drawing.dll', "$net\System.Runtime.dll", "$net\System.Runtime.InteropServices.WindowsRuntime.dll", "$net\System.Runtime.WindowsRuntime.dll",
  "$meta\Windows.Foundation.winmd", "$meta\Windows.Storage.winmd", "$meta\Windows.ApplicationModel.winmd"
))
$built = (New-Object Microsoft.CSharp.CSharpCodeProvider).CompileAssemblyFromSource($options, @'
using System;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Windows.Forms;
using Windows.ApplicationModel.DataTransfer;
using Windows.Storage;

[ComImport, Guid("3A3DCD6C-3EAB-43DC-BCDE-45671CE800C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IShareInterop {
  IntPtr GetForWindow(IntPtr window, [In] ref Guid id);
  void ShowShareUIForWindow(IntPtr window);
}

public class ShareForm : Form {
  DataTransferManager manager;

  public ShareForm(string path, int closeAfter, string note, string button) {
    Text = "Relay";
    ClientSize = new Size(460, 130);
    StartPosition = FormStartPosition.CenterScreen;
    FormBorderStyle = FormBorderStyle.FixedDialog;
    MaximizeBox = MinimizeBox = false;
    TopMost = true;
    Font = new Font("Segoe UI", 10);
    Controls.Add(new Label { Text = Path.GetFileName(path) + "\n" + note, Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter });
    var again = new Button { Text = button, Dock = DockStyle.Bottom, Height = 40 };
    Controls.Add(again);
    var opening = StorageFile.GetFileFromPathAsync(path);
    while (opening.Status == Windows.Foundation.AsyncStatus.Started) System.Threading.Thread.Sleep(10);
    var file = opening.GetResults();
    Shown += (s, e) => {
      Activate();
      var interop = (IShareInterop)WindowsRuntimeMarshal.GetActivationFactory(typeof(DataTransferManager));
      var id = new Guid("a5caee9b-8708-49d1-8d36-67d25a8da00c");
      manager = (DataTransferManager)Marshal.GetObjectForIUnknown(interop.GetForWindow(Handle, ref id));
      manager.DataRequested += (m, args) => {
        var data = args.Request.Data;
        data.Properties.Title = Path.GetFileName(path);
        data.SetStorageItems(new IStorageItem[] { file });
        // L'application peut lire le fichier bien après : la fenêtre se cache, mais le programme reste jusqu'à CloseAfter.
        data.ShareCompleted += (d, a) => BeginInvoke(new Action(Hide));
        data.ShareCanceled += (d, a) => BeginInvoke(new Action(Close));
      };
      again.Click += (b, c) => interop.ShowShareUIForWindow(Handle);
      interop.ShowShareUIForWindow(Handle);
    };
    var timer = new Timer { Interval = closeAfter * 1000 };
    timer.Tick += (s, e) => Close();
    timer.Start();
  }

}
'@)
if ($built.Errors.HasErrors) { throw ($built.Errors | Out-String) }
$form = New-Object $built.CompiledAssembly.GetType('ShareForm').FullName ((Resolve-Path -LiteralPath $Path).ProviderPath), $CloseAfter, $note, $button
[System.Windows.Forms.Application]::Run($form)
