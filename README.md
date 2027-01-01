# OpenComputer

OpenComputer è un’app desktop per Windows, macOS e Linux che riunisce un assistente con cui parlare, un agente capace di usare gli strumenti del computer e un browser integrato. Si può conversare in modalità **Chat** oppure affidare un lavoro in modalità **Agente**: l’agente legge e scrive file, esegue comandi autorizzati, apre pagine, prepara documenti, immagini e presentazioni, e mostra il proprio piano passo dopo passo. Chat, file e impostazioni restano sul tuo computer: escono solo le richieste ai servizi che scegli di collegare e le pagine che apri nel browser integrato.

![Una chat spiega come funziona l’indice di un database con uno schema e un grafico](images/readme-hero.png)

## Download — versione 1.7.0 beta

- **Windows 10 e 11 (x64)**: [OpenComputer-1.7.0-Setup.exe](https://github.com/Alexmen97/OpenComputer/releases/download/v1.7.0/OpenComputer-1.7.0-Setup.exe)
- **Windows 11 ARM64**: [OpenComputer-1.7.0-arm64-Setup.exe](https://github.com/Alexmen97/OpenComputer/releases/download/v1.7.0/OpenComputer-1.7.0-arm64-Setup.exe)
- **macOS 13 o successivo (Apple Silicon e Intel)**: [OpenComputer-1.7.0-mac.dmg](https://github.com/Alexmen97/OpenComputer/releases/download/v1.7.0/OpenComputer-1.7.0-mac.dmg)
- **Impronte SHA-256**: [SHA256SUMS-1.7.0.txt](https://github.com/Alexmen97/OpenComputer/releases/download/v1.7.0/SHA256SUMS-1.7.0.txt)
- **Note e versioni precedenti**: [pagina Releases](https://github.com/Alexmen97/OpenComputer/releases)

### Requisiti

- **Sistemi**: Windows 10/11 x64, Windows 11 ARM64, macOS 13 o successivo con chip Apple o Intel.
- **Linux**: su x64 si compila dai sorgenti e non è stato provato dal vivo; Linux ARM64 solo compilazione dai sorgenti, non verificata.
- **Spazio**: su Windows x64 tieni almeno 1 GB libero, che copre l’app, il modello di dettatura e i file temporanei dell’installazione.

| Sistema | App installata | Modello di dettatura, facoltativo |
|---|---|---|
| Windows x64 | circa 466 MB | circa 252 MB |
| macOS universale | circa 626 MB | circa 252 MB |
| Linux x64 | circa 391 MB | circa 252 MB |
| Windows ARM64 | circa 466 MB | circa 252 MB |

**Avvisi all’apertura.** Gli installer Windows non sono firmati e il DMG per macOS non è notarizzato da Apple, quindi il sistema può mostrare un avviso di protezione. L’app non si aggiorna da sola: le nuove versioni si scaricano dalla pagina Releases.

### Novità della 1.7.0

- **Dettatura offline**: si detta nel campo del messaggio e il testo viene trascritto sul computer, senza inviare l’audio a nessun servizio. Una volta scaricato il modello, funziona senza connessione.
- **File prodotti**: una raccolta nella barra laterale con i file che l’agente ha creato o esportato nelle chat, ricerca per nome e per chat, categorie, anteprima sicura e azioni per aprire, mostrare in cartella o tornare al messaggio. In ogni chat, **File della chat** mostra separati i file generati e gli allegati.
- Include tutto quello che c’era nella 1.6.10: ricerca nelle chat per parole e per significato, Grok, chat spostabili tra cartelle, consumi e modelli preferiti, e le correzioni precedenti.

## Dettatura offline

Premi il microfono nel campo del messaggio, detta e scegli **Inserisci**. Funziona nella chat principale, nella vista divisa, nella mini chat e nella chat rapida.

- **Inserisci** si attiva appena c’è audio, anche mentre stai ancora parlando: non serve mettere in pausa.
- Il testo si aggiunge in fondo alla bozza, dove puoi correggerlo prima di inviarlo. Un solo Annulla (Ctrl+Z o ⌘+Z) lo toglie.
- Puoi mettere in pausa, riprendere o annullare. Si detta in un campo alla volta.
- Finché la dettatura è aperta, **Invia** e **Invia un suggerimento** restano sospesi e appaiono attenuati. **Shift+Invio** aggiunge un ritorno a capo.
- Se l’agente sta lavorando, **Ferma** resta disponibile finché il campo è vuoto.

![OpenComputer con la dettatura in pausa e il testo dettato già modificabile nel campo del messaggio](images/readme-dettatura-offline.png)

La voce viene trascritta sul tuo computer: l’audio non viene inviato a nessun servizio. Il modello è **Whisper Small multilingue** (ONNX a 8 bit), eseguito con ONNX Runtime.

- **Primo uso.** Il modello non è incluso nell’installer. Senza modello il primo clic sul microfono mostra la guida «Scarica il modello per dettare offline.» con **Apri impostazioni** e **Chiudi**. Il pulsante **Apri impostazioni** porta alla sezione Dettatura offline, da cui parte il download.
- **Download.** Si fa una volta sola, con un avanzamento visibile, da una versione fissa pubblicata su Hugging Face. L’app controlla dimensione e impronta SHA-256 di ogni file. Da quel momento puoi dettare senza connessione.
- **Lingua.** Si sceglie in **Impostazioni → Composizione → Dettatura offline**. All’inizio è quella dell’app, se il modello la supporta, altrimenti viene rilevata automaticamente. Sono disponibili tutte le lingue del modello, tra cui italiano, inglese, francese, portoghese, russo, ucraino e cinese.

![Le impostazioni di dettatura offline con la lingua italiana e il modello installato](images/readme-impostazioni-dettatura.png)

I dettagli su provenienza, versione, integrità e licenza del modello sono in [`licenses/Whisper-Model.txt`](licenses/Whisper-Model.txt) e [`THIRD-PARTY-LICENSES.txt`](THIRD-PARTY-LICENSES.txt).

## File prodotti

Apri **File prodotti** dalla barra laterale: la raccolta mostra i file che le chat registrano come creati o esportati dall’agente, con ricerca per nome (con estensione) o per titolo della chat, senza distinzione di maiuscole e accenti, e filtro per categoria: Tutti, Documenti, Immagini, Audio e video, Codice e dati, Altro.

![La raccolta File prodotti, filtrata per laboratorio, accanto a una chat con file generati e allegati](images/readme-file-prodotti.png)

Ogni riga apre una scheda con nome completo, chat, data e dimensione note, un’anteprima quando il formato lo permette e le azioni **Apri**, **Mostra in cartella**, **Vai al messaggio** e **Chiudi**. Le stesse azioni sono nel menu ⋯ della riga.

- **Con anteprima**: testo UTF-8, compresi Markdown, sorgenti e CSV, fino a 64 KiB e 200 righe; immagini PNG, JPEG e WebP fino a 8 MiB e 16 megapixel. Se il testo è più lungo, la scheda segnala l’anteprima parziale.
- **Solo informazioni**: PDF, documenti Office, audio, video, SVG, HTML, archivi ed eseguibili.
- **Sicurezza**: nella scheda non vengono eseguiti script né caricati link o risorse remote. La raccolta non avvia programmi, script, installer o scorciatoie. Per i file ordinari che l’app non sa mostrare, **Apri nell’app di sistema** chiede conferma.

Se un file è stato spostato, sostituito o non è più disponibile, la scheda e la riga lo segnalano.

Nella testata di ogni chat il pulsante **File della chat** apre la vista locale con due sezioni, **Generati** e **Allegati**, con i rispettivi conteggi e l’origine indicata nella scheda («Generato dall’agente» o «Allegato al messaggio»). Gli stessi file compaiono come schede sotto il turno che li ha prodotti o che li ha portati. Gli allegati senza più un percorso sul disco restano elencati come non disponibili. **Vai al messaggio** apre la chat nel pannello principale senza sostituire l’altra vista divisa, carica anche i turni fuori dalla finestra corrente e porta il focus sul messaggio.

**Che cosa raccoglie.** L’app non esplora il disco. Mostra i file che le chat registrano come creati, riscritti o esportati dall’agente, e quelli cambiati nella cartella di lavoro mentre l’agente eseguiva un comando con l’app aperta. Restano fuori i file modificati fuori dalla cartella della chat, quelli creati da altri programmi e quelli prodotti da comandi eseguiti prima della 1.7.0. Per le chat precedenti valgono solo le informazioni già salvate nei messaggi.

**Chat protette da password.** Non entrano mai nella raccolta, nemmeno da sbloccate: nomi, titoli, conteggi, percorsi e anteprime restano fuori. I loro file si vedono solo da **File della chat**, dopo lo sblocco, e la vista si richiude quando la chat viene bloccata.

## Che cosa sa fare

### Chat e Agente

In modalità **Chat** si conversa con il modello scelto; in modalità **Agente** il modello può usare gli strumenti: leggere e scrivere file, eseguire comandi con i permessi decisi dall’utente, navigare nel browser integrato, preparare documenti, scaricare o esportare contenuti. I permessi si scelgono per ogni chat e i file dell’app sono protetti anche in modalità automatica. Il piano del lavoro compare in cima alla chat con i passi fatti, in corso e da fare.

![Il piano in cima alla chat, con un passo fatto, uno in corso e uno da fare](images/readme-plan.png)

### Estensioni: connettori, plugin e MCP

Dalle impostazioni si collegano estensioni e server MCP, si importano plugin e skill e si abilitano i loro strumenti. Le credenziali sono cifrate con la protezione del sistema operativo e tenute fuori dai file di configurazione. Se il sistema non offre la cifratura, per esempio su un Linux senza portachiavi, vengono salvate sul disco senza cifratura.

![La pagina Estensioni con le schede Connettori, Plugin e MCP](images/readme-extensions.png)

### Un modello per ogni aiutante

Una chat può avvalersi di aiutanti con modello e impegno propri; la scheda di avvio mostra chi è al lavoro e che cosa fa.

![La scheda di avvio di tre aiutanti, con modello e impegno per ciascuno](images/readme-helpers.png)

### Più modelli insieme

Si possono mettere a confronto più modelli sulla stessa domanda, fianco a fianco, e scegliere la risposta da tenere.

![Due modelli rispondono alla stessa domanda, uno accanto all’altro](images/readme-models.png)

### Il pulsante IA nel campo di testo

Il pulsante con le scintille migliora o riformula la bozza prima dell’invio, con l’anteprima del testo riscritto nel campo.

![Il menu per migliorare o riformulare una bozza prima di inviarla](images/readme-improve.png)

### I file si aprono nell’app

Il visualizzatore apre documenti, tabelle, PDF, immagini, video e audio dalla chat o dagli allegati. Il testo e le tabelle sono mostrati con i colori dell’app; un PDF viene mostrato nel lettore integrato; i formati che l’app non sa disegnare si aprono con il programma di sistema.

![Una tabella CSV aperta nel visualizzatore, con fornitore, importo e consegna](images/readme-files.png)

### Disegni, codice e spiegazioni visive

Le risposte possono contenere schemi, grafici, diagrammi e blocchi di codice evidenziati; alcuni diagrammi sono interattivi e seguono il tema chiaro o scuro.

![Una chat spiega come si forma la pioggia con uno schema in tre passaggi](images/readme-visualization.png)

![Un ciclo spiegato riga per riga, con i valori delle variabili e il totale](images/readme-code.png)

### Foto, video e contenuti multimediali

Si possono allegare foto, video e PDF; l’agente può guardare fotogrammi, leggere le pagine e mostrare immagini nella risposta. In Chat si possono anche generare immagini, video e audio con i servizi collegati.

![Una chat con una locandina, un lettore audio e la barra dei controlli sopra il campo del messaggio](images/readme-media.png)

![Due aree di una foto segnate, con le note elencate a destra](images/readme-photo-notes.png)

### Browser integrato, account e ricerca

Il browser integrato ha schede, cronologia e un proprio cursore; l’agente può lavorarci quando glielo si chiede, con il controllo che passa all’utente quando serve. La ricerca nelle chat trova per parole e, se attivata, per significato, tutto sul computer. Le routine e il calendario ricordano gli appuntamenti; le note e la memoria tengono il contesto tra un turno e l’altro.

![Una conversazione accanto al catalogo di una biblioteca aperto nel browser integrato](images/readme-browser.png)

![Il calendario piccolo con il mese, gli eventi di oggi e i promemoria](images/readme-calendar-peek.png)

![La ricerca delle chat con le righe in cui è stata trovata una parola](images/readme-search.png)

### Chat rapida, mini chat e vista divisa

La **chat rapida** si apre con una combinazione di tasti e sta sopra le altre finestre; la **mini chat** è una conversazione secondaria legata alla chat sullo schermo; la **vista divisa** affianca due chat. Si può dettare in tutti e quattro i campi: chat principale, vista divisa, mini chat e chat rapida. Il pulsante **File della chat** è nella testata, non nel campo del messaggio, e compare quando la chat ha almeno un messaggio.

![La chat rapida con la mascotte computer e il campo del messaggio](images/readme-quick.png)

![La mini chat sopra la conversazione principale, con il browser accanto](images/readme-mini.png)

### Consumi, provider e scelte

La pagina dei consumi mostra quanto hanno usato i servizi collegati; i modelli preferiti restano in cima al selettore. Le chiavi API si inseriscono nelle impostazioni e vengono cifrate con la protezione del sistema operativo, quando è disponibile. L’aspetto, la lingua, i colori, gli sfondi e la grandezza dell’interfaccia si scelgono in **Impostazioni → Aspetto**.

![Il riquadro dei consumi aperto sopra il suo pulsante, con ChatGPT, Anthropic e Grok](images/readme-usage.png)

![Il selettore a due colonne con i servizi a sinistra e i modelli a destra](images/readme-model-picker.png)

![Le impostazioni di Aspetto con colori, sfondi, trame e sfondi animati](images/readme-appearance.png)

## Privacy

- La dettatura avviene sul computer. L’audio non viene inviato a nessun servizio, nemmeno in caso di errore. Una volta scaricato il modello, non serve la rete.
- **File prodotti** lavora sui messaggi salvati nell’app e sui percorsi che quei messaggi citano; non esplora il disco. Le chat con password restano fuori dalla raccolta globale e i loro metadati non vengono conservati in un archivio separato.
- Nelle richieste ai provider l’app si presenta con il proprio nome; le chiavi e i token sono cifrati con la protezione del sistema operativo, quando è disponibile. Nessuna telemetria d’uso viene inviata.
- Le ricerche, la memoria, le preferenze, il calendario, le note e i file delle chat restano nel profilo locale dell’app. I dati si possono separare usando profili diversi (`--user-data-dir`).

## Compilare e provare

Servono Node.js 22 o successivo, npm e, per i pacchetti Windows, gli strumenti di electron-builder (scaricati alla prima build). Dalla cartella del progetto:

```bash
npm install          # dipendenze (electron 44, electron-builder, ONNX Runtime, tokenizzatore)
npm start            # avvia l’app dai sorgenti
npm test             # test Node, compresi i controlli di dettatura e file (tests/dictation-files.cjs)
npm run test:files-ui # raccolta file, anteprime, azioni e chat protette (profilo isolato)
```

Il test completo della dettatura usa un microfono simulato e un modello già scaricato:

```bash
OPENCOMPUTER_ASR_MODEL_DIR=/percorso/whisper-small-q8 \
OPENCOMPUTER_ASR_AUDIO=/percorso/frase-16k-mono.wav \
npm run test:dictation-ui
```

Il modello per le prove si scarica dalla stessa revisione fissata in `desktop/asr-model.js` (file e SHA-256 in `licenses/Whisper-Model.txt`). I test usano un profilo e una cartella HOME temporanei e non toccano i dati reali.

Pacchetti:

```bash
npm run dist              # Windows x64: dist/OpenComputer-1.7.0-Setup.exe
npm run dist -- --arm64   # Windows ARM64 (rinominare in OpenComputer-1.7.0-arm64-Setup.exe)
npm run dist:mac          # macOS universale: dist/OpenComputer-1.7.0-mac.dmg
npm run dist:linux        # Linux x64: dist/OpenComputer-1.7.0-linux.tar.gz
```

Per ogni pacchetto si calcolano le impronte SHA-256 e si compila `SHA256SUMS-1.7.0.txt`. Senza chiavi di firma, Windows mostra l’avviso SmartScreen e macOS chiede conferma all’apertura del DMG.

## Limiti noti della 1.7.0 beta

**Installazione**
- Gli installer Windows non sono firmati e il DMG per macOS non è notarizzato: il sistema può mostrare un avviso.
- Su Windows x64 l’app è stata provata in una macchina virtuale Windows 11, non su un PC fisico.
- Non abbiamo ancora provato l’app dal vivo su Windows ARM64, Windows 10, Linux e su un Mac Intel.

**Dettatura**
- Il modello va scaricato a parte: 251.592.633 byte, circa 252 MB. Per il download serve una connessione.
- Il testo compare solo dopo **Inserisci**, non mentre parli. Il timer indica la durata della registrazione.
- La qualità dipende da voce, microfono e rumore: rileggi la bozza prima di inviarla.
- La velocità dipende dal computer. Per circa 5 secondi di audio sono serviti 4–6 secondi su un Mac con chip Apple e 7–43 secondi su una VM Windows 11 a 4 vCPU. La prima trascrizione comprende il caricamento del modello. Non abbiamo misure su un PC Windows fisico.
- Su macOS il modello gira in WebAssembly. Su Windows e Linux l’app prova prima il motore nativo.

**File prodotti**
- Non vede i file creati fuori dalla cartella della chat, da altri programmi, da comandi in background finiti dopo la chiusura dell’app o da comandi eseguiti prima della 1.7.0.
- Le immagini, i video e gli audio generati dai servizi collegati restano nella chat e non entrano nella raccolta.
- L’anteprima copre solo testo UTF-8 (64 KiB, 200 righe) e immagini PNG, JPEG e WebP (8 MiB, 16 megapixel).
- Gli altri formati ordinari si aprono con l’app di sistema. Eseguibili, installer, script, scorciatoie e contenuti attivi non vengono mai avviati dalla raccolta.

**Chat protette da password**
- Il titolo resta leggibile nel file locale `store/index.json`, come nella 1.6.10. File prodotti non lo usa e non lo mostra.

**Chat rapida**
- Nella chat rapida i nomi dei modelli più lunghi appaiono abbreviati.

**Servizi collegati**
- Non abbiamo provato account reali di tutti i servizi, né modelli video reali. L’app non include chiavi.

## Licenze e avvisi

OpenComputer è distribuito con licenza MIT: il testo completo, con gli avvisi di copyright, è in [`LICENSE`](LICENSE). Gli avvisi delle librerie incluse (tra cui ONNX Runtime, `@huggingface/tokenizers`, `@anthropic-ai/sdk` e `standardwebhooks`) sono in [`THIRD-PARTY-LICENSES.txt`](THIRD-PARTY-LICENSES.txt). Il modello di dettatura, scaricato separatamente, è sotto Apache License 2.0: provenienza, revisione, dimensioni e SHA-256 sono in [`licenses/Whisper-Model.txt`](licenses/Whisper-Model.txt), il testo della licenza in [`licenses/Apache-2.0.txt`](licenses/Apache-2.0.txt). Icona, mascotte computer e interfaccia sono di OpenComputer.
