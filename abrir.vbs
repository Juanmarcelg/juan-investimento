' Abre o Financa Jeito Simples como um programa: liga o servidor escondido e abre a janela do app.
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = dir

' Liga o servidor sem mostrar janela preta (se ja estiver ligado, ele so avisa e fecha)
sh.Run "cmd /c node server.js >> """ & dir & "\registro.txt"" 2>&1", 0, False
WScript.Sleep 1500

' Abre em janela propria (sem barra de endereco). Tenta Edge, depois Chrome, depois o navegador padrao.
On Error Resume Next
sh.Run "msedge --app=http://localhost:3000", 1, False
If Err.Number <> 0 Then
  Err.Clear
  sh.Run "chrome --app=http://localhost:3000", 1, False
  If Err.Number <> 0 Then
    Err.Clear
    sh.Run "http://localhost:3000", 1, False
  End If
End If
