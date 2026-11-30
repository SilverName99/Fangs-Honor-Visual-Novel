// Puntea dintre joc și calculator, doar în .exe: jocul poate scrie și citi salvările din folderul „Salvări”
// de lângă el (cerut de autor), fără să aleagă de fiecare dată locul. Nimic altceva de pe disc nu-i e la îndemână
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fangsExe', {
  salvari: {
    scrie: (text, eticheta) => ipcRenderer.invoke('salvari:scrie', text, eticheta),
    lista: () => ipcRenderer.invoke('salvari:lista'),
    citeste: (nume) => ipcRenderer.invoke('salvari:citeste', nume),
    sterge: (nume) => ipcRenderer.invoke('salvari:sterge', nume),
    deschideDosarul: () => ipcRenderer.invoke('salvari:deschide'),
  },
});
