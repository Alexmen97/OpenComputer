# OpenComputer

**Visualize, explore and learn in a new way, with OpenComputer.**

OpenComputer is an open desktop AI agent for macOS, Windows and Linux with a built-in browser, code execution, drawing engine, and a friendly animated computer mascot with interactive gaze, blinking and animated expressions.

Versione locale: **1.6.0**.

Autore del progetto OpenComputer: **Alessandro Striano**.

OpenComputer è un progetto indipendente: interfaccia, mascotte computer desktop, verifiche di release e namespace di archiviazione propri.

---

## 🖥️ Avvio e Sviluppo Locale

Requisiti: **Node.js 22+** (verificato con Node v26 su macOS Apple Silicon).

```bash
# 1. Installazione dipendenze
npm install

# 2. Avvio dell'app desktop in locale
npm start
```

### Isolamento dei Dati
OpenComputer utilizza namespace dedicati:
- **Profilo & Cache Electron:** `~/Library/Application Support/OpenComputer` (su macOS)
- **Archivio Chat & File:** `~/OpenComputer/Chats/`
- **Store dell'app** (comprese le immagini di sfondo della chat: `backdrops/index` e `backdrops/<id>`): `<profilo>/store/`
- **Namespace chiavi Web:** `opencomputer:`
- **Partizioni Glimpse/Browser:** `opencomputer-glimpse`, `persist:browser` (dentro il profilo Redesign)

Per avviare l'app con un profilo temporaneo isolato da test (consigliato per QA):
```bash
npx electron . --user-data-dir=/tmp/opencomputer-qa-profile
```

---

## 📦 Packaging & Build macOS (.app e .dmg)

Per produrre il pacchetto `.app` e l'installer `.dmg` per Apple Silicon (arm64):
```bash
npm run dist:mac:arm
```
Gli artefatti generati si trovano in `dist/`:
- `dist/mac-arm64/OpenComputer.app`
- `dist/OpenComputer-1.5.2-mac.dmg`

L'icona nativa dell'applicazione macOS e del volume DMG viene generata con slot nativi a 16 e 32 px in `build/icon.icns` per evitare anomalie grafiche a bassa risoluzione.

---

## ✨ Novità della versione 1.6.0
- **Più modelli insieme in Chat:** da due a quattro modelli rispondono alla stessa domanda affiancati, ognuno con il proprio livello di impegno e la propria finestra di contesto; si sceglie la risposta migliore e le altre spariscono.
- **Unire il meglio:** un modello compone una sola risposta dalle parti più forti di tutte, disegni, grafici e widget compresi. Si possono marcare dei passaggi e la risposta si costruisce attorno a quelli.
- **Confronta con…:** sotto una risposta di una chat a modello singolo si chiede la stessa domanda a un altro modello e si tiene la risposta migliore.
- **Il browser dentro la chat:** quando l'agente lavora nel browser con il pannello chiuso, una finestra dal vivo nella chat mostra pagina, puntatore e clic; il browser si può prendere in mano e restituire.
- **Correzioni:** il menu di selezione si chiude con un clic accanto al testo; i widget non escono più dalle schede strette.

---

## ✨ Novità della versione 1.5.9
- **Chat accanto a OpenComputer:** selettore in cima alla barra laterale per passare a una chat essenziale con ricerca web, note, routine, calendario e memoria, senza accesso a file, terminale o browser. Chat, pin e bozze restano separati.
- **Imparare il codice passo per passo:** chiedendo di spiegare o insegnare codice, la risposta mostra un piccolo programma eseguibile riga per riga — riga attiva, lettura ed esito, valori delle variabili — con «Indovina» prima dei passaggi chiave.
- **Lettere e traduzioni su scheda:** copia del testo in un clic o riscrittura immediata più naturale, più cortese o più breve, senza generare una nuova risposta.
- **Nuovi provider:** abbonamento OpenCode Go, chiavi OpenCode e GitHub Copilot tramite Copilot CLI ufficiale; Impostazioni → Provider è ora una griglia di loghi.
- **Portoghese e Cinese semplificato:** cambio lingua fluido senza ricaricamento visibile della finestra e scaricamento dalla memoria delle chat inattive, che si riaprono dal punto lasciato.

---

## ✨ Novità della versione 1.5.8
- **Calendario integrato nella barra laterale:** giorno, tre giorni, settimana, mese e attività. Trascina gli impegni, scrivili a parole in quattro lingue; i promemoria arrivano dall'applicazione stessa in orario, anche con la finestra chiusa. Possibilità di visualizzare calendari Google, iCloud e Outlook tramite link iCalendar.
- **L'agente legge e aggiorna il calendario:** l'agente consulta gli appuntamenti, verifica date e giorni feriali; «ricordami venerdì alle 18 di chiamare mamma» diventa un promemoria reale, e le voci dell'utente vengono modificate solo previa autorizzazione esplicita.
- **Note in stile Mac:** galleria con anteprime, titoli, colori e checklist; l'agente modifica le note direttamente sul posto preservando la formattazione manuale.
- **Tattiche sportive nelle risposte:** lavagna interattiva dal vivo per calcio, hockey, basket e rugby in cui trascinare i giocatori con calcolo istantaneo di fuorigioco, passaggi e tiri; tabella comparativa dei giocatori.
- **Invia ora per messaggi in coda:** invio immediato di un messaggio in attesa (stile Claude Code); l'agente interagisce con frame all'interno delle pagine (chat di supporto, moduli di pagamento); il flusso di chat non si interrompe a metà durante risposte veloci.
- **Regole per l'agente (Impostazioni → Regole):** definisci vincoli e permessi a parole, costruisci regole a blocchi o importa hook compatibili con Claude Code; il modello di chat trasforma le indicazioni in regole invalicabili.

---

## ✨ Novità della versione 1.5.6
- **Memoria più solida nelle chat lunghe:** quando una chat viene riassunta, tutto ciò che segue l'ultimo riassunto entra intero (messaggi, risposte, chiamate ai tool e risultati), le conversazioni lunghe a parti, e i dati di un compito in corso vengono riportati per esteso.
- **Risparmio di token:** un arco nel compositore decide quanto può crescere una chat, da 500K a 100K. Viene riassunta prima e ogni risposta costa meno; con i modelli che fanno pagare di più oltre una soglia (Claude Haiku, GPT con chiave API, Gemini Pro) resta sempre sotto quella soglia.
- **OpenComputer Max e OpenComputer Max+:** sullo stesso arco, per i lavori in cui non va perso nulla. La memoria della chat contiene 80.000 o 120.000 caratteri, i riassunti sono più completi e più conversazione resta parola per parola.
- **Disegni per la contabilità e le tasse** di ogni paese, e statistiche della chat che mostrano quanti token sono passati a prezzo pieno e quanti dalla cache.
- **Modelli Ollama che vedono le immagini** sono indicati come tali e hanno un contesto di 128K; i modelli troppo piccoli per il lavoro dell'agente sono nascosti, e dopo ogni aggiornamento compare una card «Novità».

---
## ✨ Novità della versione 1.5.5
- **Helper in background:** l'agente può chiudere il turno mentre gli helper lavorano e parlare con l'utente nel frattempo; al termine torna da solo con i loro report.
- **Fine senza perdere lavoro:** gli helper fermati conservano la conversazione e, su «continua», riprendono da dove si erano fermati, anche dopo il riavvio.
- **L'agente non tace:** il passo in corso resta visibile anche sotto un messaggio inviato durante il lavoro, e mentre il modello pensa si vede a cosa sta pensando.
- **Immagini di sfondo della chat:** Impostazioni → Aspetto → Immagine di sfondo, fino a dodici, una per tema, dietro un velo che tiene leggibili le parole.
- **Rete più paziente:** la caduta del collegamento a ChatGPT si nota in 30 secondi invece di 5 minuti, lo stream DeepSeek silenzioso non attende più all'infinito e l'isola degli helper mostra un anello con il numero al lavoro.

---

## ✨ Novità della versione 1.5.2
- **Allegati e upload nel browser integrato:** Supporto per `browser_upload` e selezione file nativa tramite Chromium CDP nelle pagine web del browser integrato.
- **Permessi ASK persistenti per chat:** Possibilità di memorizzare permessi "Consenti sempre" per tipo di azione o comando esatto, con opzione di ripristino ("Reimposta permessi ASK").
- **Controllo di stop nel compositore:** Il pulsante di invio si trasforma contestualmente in "Interrompi agente" quando l'agente è attivo con campo vuoto.
- **Anteprima foto nel compositore:** Visualizzazione e verifica anteprima delle foto allegate prima dell'invio.
- **Riconnessione resiliente e overload retry:** Gestione e recupero trasparente dei modelli durante i picchi di carico dei provider.
- **Suite di test ampliata:** 19 test unitari e 10 test di interfaccia.

---

## 🤖 Mascotte Computer Animata

La mascotte proprietaria è implementata come Web Component (`<computer-thinking>`):
- **Componente:** `computer-thinking.js`
- **Asset master:** `design-assets/computer-mascot.svg`, `design-assets/computer-icon.svg`, `design-assets/computer-icon.png`
- **Animazioni:** occhi dinamici, doppio riflesso, guance rosate, bocca con espressioni interattive e rispetto rigoroso delle preferenze `prefers-reduced-motion`.

---

## ⚖️ Autore e Licenza

- **Autore:** Alessandro Striano
- **Licenza:** [MIT License](LICENSE)
