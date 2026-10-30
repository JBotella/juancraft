' Juancraft: abre el juego en su propia ventana, sin la consola del servidor.
' Doble clic aquí (o en un acceso directo a este archivo). Al cerrar la ventana del juego
' el servidor se para solo. Si algo falla, usa jugar.bat, que muestra los mensajes.

Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = dir

' Opcional: guardar las partidas en otra carpeta o usar otro puerto (quita el ' del principio).
' sh.Environment("Process")("SAVES_DIR") = "C:\Users\" & sh.ExpandEnvironmentStrings("%USERNAME%") & "\OneDrive\JuanCraft\saves"
' sh.Environment("Process")("PORT") = "8081"

If sh.Run("cmd /c where node >nul 2>nul", 0, True) <> 0 Then
  MsgBox "No se encuentra Node.js. Instálalo desde https://nodejs.org y vuelve a intentarlo.", 16, "Juancraft"
  WScript.Quit 1
End If

' 0 = ventana oculta; False = no esperar.
sh.Run "node """ & dir & "\server.js"" --app", 0, False
