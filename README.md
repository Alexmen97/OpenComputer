**Visualizza, esplora e impara in un modo nuovo, con OpenComputer.**

![OpenComputer spiega un processo con uno schema nella chat](images/readme-visualization.png)

# OpenComputer

![Versione](https://img.shields.io/badge/versione-1.6.6-6C7BFF) ![Licenza](https://img.shields.io/badge/licenza-MIT-2E7D32)

**v1.6.6 beta**

Novità di questa versione:
- **Estensioni (Connettori, Plugin e MCP):** collega 66 servizi cloud (Notion, Linear, Figma, GitHub, Vercel, Supabase e altri) con OAuth 2.1 dal browser, OAuth statico o endpoint personalizzati; installa plugin di Claude Code (`.zip`, cartelle o 8 pacchetti pronti) e aggiungi server MCP incollando un JSON, un comando `npx`/`uvx`/`claude mcp add` o un URL direttamente in una chat dell'agente.
- **Immagini, video e audio in Chat:** sei nuovi provider (Hugging Face con instradamento HF PRO e modelli di testo, Google Gemini con Imagen, Veo e Gemini 2.5, fal.ai, Replicate, ElevenLabs e Suno), più la generazione di immagini con OpenAI, OpenRouter e API personalizzate. Nel compositore c'è una barra di controlli per formato e qualità, con anteprime animate e lettori audio con forma d'onda.
- **Modello e impegno per ogni aiutante:** quando l'agente avvia da 1 a 3 aiutanti, scegli modello e impegno di ciascuno in un'unica scheda prima di partire; ogni aiutante tiene il proprio modello anche dopo `send_message` e compatta sulla propria finestra di contesto.
- **Chat rapida, Chat e domande:** l'agente della chat rapida usa il browser integrato con un'anteprima dal vivo che si apre nella finestra principale; in Chat arrivano la mini chat, le schede domande interattive e lo scorrimento automatico fluido nelle schede multi-modello.
- **Provider, passaggi compattati e correzioni:** più API personalizzate compatibili OpenAI, limiti di OpenCode Go, i passaggi completati dell'agente raccolti sotto un solo pulsante (la copia prende solo la risposta finale), menu col tasto destro sulle chat, Markdown nei messaggi dell'utente, bozze conservate quando arriva una conferma, e correzioni per Dock e menu di macOS, `Cmd+A` nel browser, percorsi Copilot CLI su macOS e Linux e tasti numerici nelle schede domande.

[Windows versione 1.6.6](https://github.com/Alexmen97/OpenComputer/releases/download/v1.6.6/OpenComputer-1.6.6-Setup.exe)

[Windows ARM versione 1.6.6](https://github.com/Alexmen97/OpenComputer/releases/download/v1.6.6/OpenComputer-1.6.6-arm64-Setup.exe)

[macOS versione 1.6.6](https://github.com/Alexmen97/OpenComputer/releases/download/v1.6.6/OpenComputer-1.6.6-mac.dmg)

Gli installer non sono firmati: al primo avvio macOS chiede di confermare l'apertura e Windows mostra l'avviso SmartScreen. Le impronte dei file sono in [`SHA256SUMS-1.6.6.txt`](https://github.com/Alexmen97/OpenComputer/releases/download/v1.6.6/SHA256SUMS-1.6.6.txt). Tutte le versioni sono nella pagina [Releases](https://github.com/Alexmen97/OpenComputer/releases).

OpenComputer è un agente desktop per Windows, macOS e Linux. Esegue comandi, modifica file, usa git e lavora sul web in un browser tutto suo. E mostra quello che spiega: grafici, schemi, foto e video stanno accanto al testo.

## Estensioni: connettori, plugin e MCP

In Impostazioni → Estensioni c'è un unico posto per collegare servizi e aggiungere capacità. I connettori si accendono con l'accesso dal browser (OAuth 2.1), con un token o senza account; i plugin arrivano da GitHub, da un archivio `.zip` o da una cartella, e otto pacchetti pronti partono con un clic; i server MCP si aggiungono incollando un JSON, un comando o un URL. Gli strumenti collegati compaiono all'agente in tutte le chat.

![La pagina Estensioni con le schede Connettori, Plugin e MCP](images/readme-extensions.png)

## Immagini, video e audio in Chat

Quando scegli un modello che genera immagini, video o musica, sopra il campo del messaggio compare la barra dei controlli: formato, qualità, durata, numero di risultati e audio. Si genera dalla Chat e il risultato resta nella conversazione: immagini e video da aprire e salvare, audio con una forma d'onda da ascoltare e riprendere. I provider sono Hugging Face, Google Gemini, fal.ai, Replicate, ElevenLabs e Suno, più OpenAI, OpenRouter e le API personalizzate.

![La Chat con un poster, un lettore audio e la barra dei controlli per le immagini](images/readme-media.png)

## Un modello per ogni aiutante

Quando l'agente decide di dividere un lavoro e avviare da uno a tre aiutanti, prima di partire compare una scheda dove scegli modello e impegno di ciascuno. Gli aiutanti lavorano in parallelo nella stessa cartella, ognuno con la propria finestra di contesto, e il modello scelto resta anche quando il lavoro passa di mano.

![La scheda di avvio degli aiutanti con modello e impegno per ciascuno](images/readme-helpers.png)

## Un agente fatto per visualizzare

OpenComputer è un agente fatto per visualizzare. Quando una cosa si capisce meglio vedendola che leggendola, la risposta arriva con un disegno accanto, e tutta l'app è costruita perché leggere e lavorare con i documenti sia comodo. Una chat nuova non richiede una cartella: si scrive e va in Chat, in cima alla lista, con una cartella propria per i file che l'agente produce. Una chat su un progetto vive nella cartella di quel progetto.

## Più modelli insieme

In Chat, da due a quattro modelli rispondono alla stessa domanda affiancati. Ognuno ha il proprio impegno e la propria finestra di contesto, e ognuno compatta la conversazione per conto suo. Si sceglie la risposta da tenere e le altre spariscono; oppure si uniscono le parti migliori in una sola risposta, anche partendo dai passaggi che hai marcato. Sotto una risposta di una chat a modello singolo, «Confronta con…» chiede la stessa cosa a un altro modello.

![Due modelli che rispondono alla stessa domanda, affiancati](images/readme-models.png)

## Il pulsante IA nel campo di testo

Sopra il campo del messaggio c'è un pulsante che lavora sul testo scritto: corregge ortografia, punteggiatura e frasi rotte, oppure riscrive la richiesta perché sia chiara. Si sceglie il modo dall'elenco, si può dettare una regola propria, e con un clic si torna al testo di prima. Il modello che riscrive è quello della chat, o uno più piccolo se lo preferisci.

![Il menu del pulsante IA sopra il campo del messaggio](images/readme-improve.png)

## I file si aprono nell'app

Un file arrivato in chat si apre dentro OpenComputer: PDF, tabelle e documenti con le pagine, codice e Markdown con la formattazione, audio e video con i comandi. Le frecce passano da un file all'altro senza tornare al messaggio.

![Una tabella aperta nel visualizzatore dell'app](images/readme-files.png)

## Come funziona OpenComputer

L'app è costruita direttamente in JavaScript e CSS senza framework per l'interfaccia, librerie Markdown, Mermaid, librerie di grafici o framework esterni per agenti:

- **L'agente.** Il ciclo, gli strumenti (comandi, file, git, ricerca sul web, pagine, PDF, fotogrammi video), le schede di approvazione e le tre modalità di permesso.
- **Il motore dei disegni.** Legge quello che scrive un modello, lo dispone e lo disegna: schemi di flusso, curve, mappe, ricette, giornate di pasti, itinerari. Un disegno è vivo: risponde al puntatore e si può modificare dove sta.
- **Il browser.** L'agente vede una pagina come testo con elementi numerati, muove il proprio cursore, clicca, scrive e legge, in un pannello che condivide con te.
- **Il testo.** Il renderer Markdown che disegna una risposta mentre viene scritta, l'evidenziatore del codice e la matematica.
- **L'interfaccia.** Ogni controllo, il suo movimento e il suo vetro, in JavaScript e CSS.

L'app poggia su due cose soltanto: Electron, che le dà una finestra, e l'SDK ufficiale di Anthropic, che parla con Claude.

## Mostra quello che spiega

Chiedi come funziona qualcosa e la risposta arriva con i disegni: l'insieme come schema, gli andamenti come grafici, i numeri importanti come riquadri. Il motore conosce decine di tipi di disegno, da una giornata di pasti all'itinerario di un viaggio, dai grafici di fisica alle scienze. Nell'immagine in cima, un processo di ricerca è spiegato come sequenza e come ciclo.

## Uno schema con il dettaglio dentro

Un blocco porta il suo nome e una riga su cosa vi accade. Le fasi stanno in gruppi, e un processo che si ripete si chiude ad anello.

## Disegni fatti per la materia

Cibo, ricette, documenti, partite, lingue, configurazioni di PC, impostazioni di dispositivi e viaggi hanno disegni propri. Una giornata di pasti è un anello di calorie con proteine, grassi e carboidrati rispetto all'obiettivo. Un viaggio è un percorso con le sue tappe, e le parole da imparare arrivano con il suono e un esempio.

## Cambia il disegno dove sta

Un disegno non è un'immagine finita. Aprilo e cambia la disposizione, i blocchi e le frecce in una tabella, oppure modifica il sorgente. Il disegno segue mentre scrivi.

## Il codice, passo per passo

Un programma si può seguire riga per riga: la riga che gira, come si legge e come si calcola, cosa contiene ogni nome, con «Indovina» prima di un passaggio importante.

![Un programma spiegato riga per riga, con i valori delle variabili](images/readme-code.png)

## Foto e video nella risposta

Quando una cosa si vede meglio di come si racconta — un piatto, un posto, un gioco — l'agente cerca da solo immagini e video. Le immagini stanno in una pila da sfogliare, ognuna con la pagina da cui viene. Un video è una scheda con anteprima, nome e durata, e un clic lo apre nel tuo browser.

## Un piano che controlla il lavoro

Dai all'agente un obiettivo con più parti e si costruisce un piano da solo. I passi restano in cima alla chat mentre lavora, e ogni passo concluso dice cosa ha dimostrato che fosse fatto. L'agente non può chiudere finché restano passi aperti.

Prima che un passo si chiuda, OpenComputer controlla quello che può vedere: test, build o linter dopo le modifiche al codice; documenti riletti e confrontati con la richiesta; pagine a misura di telefono e di computer; fonti e citazioni nelle ricerche. Se un controllo fallisce, il passo resta aperto. Quando un passo può essere accettato solo sulla parola dell'agente, un segno vuoto lo dice chiaramente. Questi controlli rendono più difficile dichiarare fatto un lavoro senza prove, ma non possono garantire che ogni risultato sia giusto.

![Il piano dell'agente, con i passi fatti, quello in corso e quelli che restano](images/readme-plan.png)

## Un browser con il suo cursore

OpenComputer ha un browser integrato e lo guida da solo. Apre una pagina, muove il proprio cursore, clicca, scrive e vede cosa c'è sullo schermo. Il pannello sta a destra della chat. Chiudilo e l'agente continua a lavorare.

## Lavora nei tuoi account

Il pannello del browser è connesso dove sei connesso tu, così l'agente lavora dentro i tuoi account e non solo sulle pagine aperte. Un server MCP nostro gli dà il controllo che gli serve sui siti che guida. Una richiesta può coprire un giro intero: apri il mio account, dimmi le visualizzazioni degli ultimi tre post, poi leggi i commenti e tira fuori quelli che contano, sia le proposte sia i problemi che la gente ha trovato.

![L'agente nel suo browser, con il pannello a destra della chat](images/readme-browser.png)

## Routine, senza doverle nominare

Di' «controlla ogni mattina», «ricordami alle 19» o «avvisami quando il prezzo scende»: l'agente capisce che serve una routine e la imposta. Una routine può girare una volta o ripetersi, fare il lavoro mentre sei via e dirti cosa ha trovato. OpenComputer resta nella barra delle applicazioni con la finestra chiusa, così le routine girano anche allora. Girano finché l'app è in esecuzione.

## Note che tiene d'occhio

Per qualcosa a cui tornare in un momento del lavoro, di' «quando il design è pronto, ricordami dei test». L'agente la mette nel blocco note accanto alla chat e la tiene a mente. Quando quel momento arriva, la nota sale da sola e chiede se occuparsene adesso. Non agisce su una nota senza il tuo via libera. Le note aspettano un momento della conversazione; i compiti a tempo, ripetuti o in background sono routine.

## Memoria per il lavoro lungo

OpenComputer combina più tipi di memoria. Ogni chat ha un registro privato e datato: decisioni, scoperte, preferenze per il compito e dettagli da tenere. Una memoria condivisa a parte tiene quello che vale tra le chat, come chi sei e come preferisci le risposte. L'agente tiene questi registri mentre lavori, e puoi leggerli, modificarli o spegnere la memoria condivisa dalle impostazioni. Un progetto può avere istruzioni proprie in un file AGENTS.md.

Man mano che una chat cresce, OpenComputer compatta la conversazione in un riassunto che scorre, tenendo gli scambi più recenti e il registro privato della chat. Riparte dal riassunto precedente invece di rileggere tutta la chat. Insieme, questi strati sono pensati per un lavoro che continua per mesi senza doversi portare dietro tutta la conversazione nella finestra del modello. Fatti importanti possono comunque sfuggire: controlla i dettagli critici.

## Skill

OpenComputer capisce il formato aperto Agent Skills. Manda un link a una skill e aggiungila dopo averne rivisto la scheda; l'agente può poi sceglierla quando il lavoro lo richiede, oppure la scegli tu con `/nome`. Le skill sono nella barra laterale e si usano in tutte le chat.

## Trova o dirama una chat

La lente, o `Ctrl+K`, apre una ricerca in mezzo alla chat. Digita, e le chat trovate compaiono sotto, ciascuna nella sua cartella.

![La ricerca delle chat, con i risultati raggruppati sotto il campo](images/readme-search.png)

Per esplorare un'altra direzione, dirama una conversazione da un messaggio o dal suo menu. La nuova chat continua da quel punto senza cambiare l'originale; note, mini chat, cartella e password vengono con lei.

## Chat rapida, da qualsiasi punto

Premi `Alt+Spazio`, o la combinazione scelta nelle impostazioni, e una chat piccola sale sopra quello che c'è sullo schermo: prima il campo del messaggio, poi il resto. È un agente completo, chiamato da qualsiasi punto: chiedi, leggi la risposta, premi Esc. Sceglie da solo modello e impegno, cerca sul web e tiene le chat nella lista con un fulmine; le frecce nella sua testa aprono la chat nell'app. Dà un compito al suo agente e chiudi: l'agente va avanti con l'app fuori dai piedi, e la chat è segnata quando la risposta è pronta, senza che tu abbia mai aperto OpenComputer. Senza niente da fare, una chat rapida chiusa dorme.

![La chat rapida sopra il desktop](images/readme-quick.png)

## Mini chat, con un agente suo

Apri la mini chat sopra la conversazione e fai la seconda domanda che hai in mente. Fluttua: trascinala dalla testa, tira l'arco nell'angolo per ridimensionarla e continua a scrivere nella chat dietro. L'agente dentro è un agente completo che vede la cronologia della chat principale, e lavora in parallelo all'agente della chat, nella propria scheda del browser: i due si coordinano e non si pestano i piedi, si aggiungono soltanto. Chiudi una mini chat al lavoro e il suo agente va avanti da solo e finisce il compito.

![La mini chat sopra una conversazione, con il browser accanto](images/readme-mini.png)

## Quanto costa una chat

Le statistiche della chat, nel menu del più, dicono quanto ha speso una chat: i token di ogni risposta, la quota di ogni modello, quanta è arrivata dalla cache e quanto è piena la finestra di contesto. Compatta chat, accanto, libera il contesto di una conversazione lunga, e l'app lo fa da sola prima che la finestra del modello si riempia.

## Mostragli una foto, un video, un PDF

Foto, video e file si allegano dal menu del più o con un trascinamento. Un video arriva come una foto, e l'agente lo guarda fotogramma per fotogramma. Un PDF è letto come testo, e le sue pagine con foto, grafici, formule o scansioni sono guardate come immagini.

## Dillo una volta, per ogni chat

L'app parla inglese, italiano, francese, portoghese, russo e cinese, e la lingua si sceglie da Impostazioni → Generali. Nella stessa pagina scrivi come rispondere e cosa sapere di te, e aggiungi i file che OpenComputer deve avere sempre a portata di mano: appunti, una guida di stile, un CV. Ogni chat li riceve, e una chat lunga li conserva anche dopo essere stata compattata.

La memoria è l'altro lato della stessa pagina: tutto quello che OpenComputer ha ricordato di te è lì da leggere e da cambiare, da aggiungere o togliere, o da spegnere.

![Le impostazioni generali, con il menu della lingua, le istruzioni e i file per ogni chat](images/readme-general.png)

## Un compositore che ti aiuta a scrivere

Se accendi la previsione del prossimo messaggio, OpenComputer suggerisce un seguito dopo una risposta. Premi Tab o la freccia destra per metterlo nel campo del messaggio, dove puoi cambiarlo prima di inviarlo. Niente viene inviato da solo. Puoi spegnere la funzione nelle impostazioni.

![Le impostazioni del compositore per la previsione del prossimo messaggio](images/readme-composer.png)

## Rendilo tuo

Chiaro, scuro o il tema del sistema; la dimensione dell'interfaccia; e il colore dei tuoi messaggi e dello sfondo della chat, ognuno con il proprio tema. Nulla viene scelto al posto tuo: finché non scegli, i temi restano come sono sempre stati.

![Le impostazioni di aspetto con i temi chiaro, scuro e sistema, i colori dei messaggi e gli sfondi della chat](images/readme-appearance.png)

![La stessa conversazione con il tema chiaro](images/readme-light.png)

## Tre modi per far agire

**Chiedi** aspetta l'approvazione prima di comandi, modifiche ai file e web. **Auto** lavora dentro la cartella del progetto e chiede prima di un passo rischioso. **Accesso completo** non chiede.

## Scegli il modello

Scegli tra i modelli disponibili tramite i provider collegati. Puoi anche collegare un server di modelli locale come Ollama o LM Studio, o un'API compatibile con OpenAI. I modelli mostrati dipendono da quello che offre il provider o il server.

![La griglia dei provider, con i servizi collegabili](images/readme-providers.png)

## La chiave resta su questo computer

OpenComputer funziona con ChatGPT, OpenAI, Claude, DeepSeek e OpenRouter: accedi con il tuo account ChatGPT, oppure collega OpenAI, Claude, DeepSeek e OpenRouter con una chiave API. Gli altri servizi della griglia si collegano con una chiave o un token: OpenCode Go, OpenCode, Hugging Face, fal.ai, Replicate, Google Gemini, ElevenLabs e Suno (con l'eventuale indirizzo del gateway). GitHub Copilot passa dalla CLI ufficiale con `copilot login` oppure da un token GitHub facoltativo, mentre i modelli locali come Ollama e LM Studio e un'API personalizzata compatibile con OpenAI si collegano con il loro indirizzo, e per l'API la chiave è facoltativa. Chiavi e accessi restano solo sulla tua macchina, cifrati dal sistema operativo, e la lista dei modelli arriva da ogni provider stesso. Qualsiasi chat si può anche chiudere con una password: è cifratura vera sul tuo computer, non una schermata di blocco.

## Si apre con il computer

L'app parte con una schermata propria. Il computer attraversa la nebbia, poi compare il nome OpenComputer.

![La schermata iniziale, con la mascotte computer e il campo del messaggio](images/readme-welcome.png)

## Compilalo tu

Lo stesso codice gira su Windows, macOS e Linux. Serve Node.js 22 o più recente.

```
npm ci
npm start
```

`npm start` avvia l'app direttamente dal codice. Per creare un installer, esegui il comando del tuo sistema su quel sistema:

- Windows: `npm run dist` crea `dist/OpenComputer-<versione>-Setup.exe`
- macOS: `npm run dist:mac` crea `dist/OpenComputer-<versione>-mac.dmg`
- Linux: `npm run dist:linux` crea `dist/OpenComputer-<versione>-linux.tar.gz`

Senza un Mac o una macchina Linux a portata di mano, un fork può compilare entrambi su GitHub: attiva le Actions, apri Build e premi Run workflow. I file compaiono nella pagina di quella esecuzione.

## Chi usa il nome OpenComputer

Se stai lavorando a un progetto legato a OpenComputer che usa «opencomputer» come parte del nome, per esempio «opencomputer-dashboard» o «opencomputer-mobile», aggiungi una nota al tuo README per chiarire che non è costruito dall'autore di OpenComputer e non è affiliato a lui in alcun modo.

## Licenza

OpenComputer è distribuito con [licenza MIT](LICENSE).
