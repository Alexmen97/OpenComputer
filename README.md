**Visualizza, esplora e impara in un modo nuovo, con OpenComputer.**

![Una chat spiega come funziona l’indice di un database con uno schema e un grafico](images/readme-hero.png)

# OpenComputer

![Versione 1.6.10](https://img.shields.io/badge/versione-1.6.10-6C7BFF) ![Licenza MIT](https://img.shields.io/badge/licenza-MIT-2E7D32)

**v1.6.10 beta**

[Windows versione 1.6.10](https://github.com/Alexmen97/OpenComputer/releases/download/v1.6.10/OpenComputer-1.6.10-Setup.exe), per Windows 10 e 11 (x64, la maggior parte dei PC)

[Windows ARM versione 1.6.10](https://github.com/Alexmen97/OpenComputer/releases/download/v1.6.10/OpenComputer-1.6.10-arm64-Setup.exe), per Windows 11 con processore ARM

[macOS versione 1.6.10](https://github.com/Alexmen97/OpenComputer/releases/download/v1.6.10/OpenComputer-1.6.10-mac.dmg), per macOS 13 o successivo con chip Apple o Intel

Su Linux puoi preparare il pacchetto dal codice seguendo [Compilalo tu](#compilalo-tu).

### Novità di questa versione

- **Cerca dentro le chat.** Trovi una chat dalle parole dette lì o dall’argomento, anche se lo dici in un altro modo. Tutto viene letto sul tuo computer.
- **Grok, con abbonamento o con chiave.** Accedi con SuperGrok, X Plus o X Premium (in beta), oppure aggiungi una chiave API di xAI.
- **Una chat va dove la porti.** Prendila dalla sua riga e lasciala su un’altra cartella. Si sposta solo la chat, i file restano dove sono.
- **I consumi a colpo d’occhio.** Il pulsante sotto l’elenco delle chat mostra il tuo servizio, il limite più vicino e quando riparte.
- **Il lavoro dell’agente in parole semplici,** modelli preferiti, video ai modelli che li guardano e meno token pagati due volte nelle chat lunghe.

L’elenco completo è nelle [note della versione](https://github.com/Alexmen97/OpenComputer/releases/tag/v1.6.10).

Le versioni precedenti sono nella pagina [Releases](https://github.com/Alexmen97/OpenComputer/releases). Visita la stessa pagina per scaricare gli aggiornamenti, che l’app non cerca in automatico.

Gli installer Windows sono privi di firma di distribuzione e il DMG macOS è privo di notarizzazione. Windows può mostrare un avviso SmartScreen e Gatekeeper può bloccare l’apertura su macOS. Puoi confrontare le impronte SHA-256 dei file scaricati con quelle in [`SHA256SUMS-1.6.10.txt`](https://github.com/Alexmen97/OpenComputer/releases/download/v1.6.10/SHA256SUMS-1.6.10.txt).

OpenComputer è un agente desktop aperto per Windows, macOS e Linux. Esegue comandi, modifica file, usa Git e lavora sul web in un browser tutto suo. Mostra quello che spiega con grafici, schemi, foto e video accanto al testo.

## Estensioni: connettori, plugin e MCP

In **Impostazioni → Estensioni** c’è un unico posto per collegare servizi e aggiungere capacità, diviso in tre schede.

- **Connettori.** 66 servizi pronti da collegare, tra cui Notion, Linear, Figma, GitHub, Vercel e Supabase. Si accendono con l’accesso dal browser (OAuth 2.1), con un token o senza account. Se manca il tuo, aggiungi un «Connettore personalizzato» con il suo indirizzo.
- **Plugin.** Pacchetti di skill, comandi, regole e strumenti, nei formati di Claude Code, Cursor e Codex. Arrivano da GitHub, da un archivio `.zip` o da una cartella, e otto pacchetti pronti partono con un clic. Se un plugin porta con sé comandi automatici, restano spenti finché non li autorizzi, e prima puoi leggerli per intero.
- **MCP.** È il formato con cui altri programmi offrono strumenti all’agente. Per aggiungere un server incolla un JSON, un comando (`npx`, `uvx` o `claude mcp add`) o un URL, anche in una chat dell’agente.

Gli strumenti collegati sono a disposizione dell’agente in tutte le sue chat.

![La pagina Estensioni con le schede Connettori, Plugin e MCP](images/readme-extensions.png)

## Immagini, video e audio in Chat

Quando scegli un modello che genera immagini, video o musica, sopra il campo del messaggio compare la barra dei controlli. A seconda del modello ci trovi formato, qualità, durata, numero di risultati e audio. Il risultato resta nella conversazione. Puoi aprire e salvare immagini e video, oppure ascoltare l’audio e spostarti lungo la forma d’onda per riprendere la riproduzione. Durante la generazione, un’anteprima animata indica che il lavoro è in corso.

I servizi sono Hugging Face, Google Gemini, fal.ai, Replicate, ElevenLabs e Suno. Hugging Face include modelli di testo e può usare il piano PRO per accedere ai modelli dei partner. Google Gemini offre anche i modelli di testo della serie Gemini 2.5, Imagen per le immagini e Veo per i video. OpenAI, OpenRouter e le API personalizzate possono generare immagini. Che cosa puoi creare dipende dal servizio e dal modello.

![Una chat con una locandina, un lettore audio e la barra dei controlli sopra il campo del messaggio](images/readme-media.png)

## Un modello per ogni aiutante

Quando un lavoro si può dividere, l’agente della chat principale può avviare fino a dieci aiutanti in parallelo. Prima di partire compare una scheda dove scegli il modello di ciascuno e quanto deve ragionare. Con «Ricorda per questa chat» le stesse scelte valgono anche per gli aiutanti successivi.

Gli aiutanti lavorano in parallelo nella stessa cartella, ognuno con una scheda del browser sua e la propria finestra di contesto, cioè il testo che un modello riesce a tenere presente. Il modello scelto resta anche quando l’agente manda un seguito allo stesso aiutante. La mini chat e la chat rapida lavorano ciascuna con il proprio agente.

![La scheda di avvio di tre aiutanti, con modello e impegno per ciascuno](images/readme-helpers.png)

## Un agente fatto per visualizzare

OpenComputer è un agente fatto per visualizzare. Quando una cosa si capisce meglio vedendola che leggendola, la risposta arriva con un disegno accanto, e tutta l’app è costruita perché leggere e lavorare con i documenti sia comodo. Puoi iniziare a scrivere anche senza scegliere una cartella. Trovi la nuova conversazione sotto «Chat», in cima all’elenco. Ha una cartella propria per i file che l’agente produce. Una chat su un progetto vive invece nella cartella di quel progetto. Sotto il campo di una chat vuota trovi quattro idee. In ogni idea puoi sostituire l’esempio con il tuo.

## Più modelli insieme

In Chat, da due a quattro modelli rispondono alla stessa domanda, uno accanto all’altro. Ognuno ha il proprio impegno e la propria finestra di contesto, e ognuno compatta la conversazione per conto suo. Scegli la risposta da tenere e le altre spariscono. Oppure usa «Unisci il meglio» per avere una sola risposta con le parti migliori, anche a partire dai passaggi che hai segnato. Le risposte diventano polvere e disegnano il computer mentre si prepara quella riunita. Sotto una risposta di una chat a modello singolo, «Confronta con…» fa la stessa domanda a un altro modello.

![Due modelli rispondono alla stessa domanda, uno accanto all’altro](images/readme-models.png)

## Il pulsante IA nel campo di testo

Appena inizi a scrivere, sopra il campo del messaggio compare un pulsante con due scintille, «Migliora». Un clic corregge ortografia, punteggiatura e frasi spezzate. La freccia accanto apre il menu. «Riformula» riscrive la richiesta perché sia chiara, «Descrivi la modifica…» segue una tua indicazione e «Aggiungi il tuo» conserva una regola tutta tua. Con «Annulla» torni al testo di prima.

A riscrivere è il modello della chat, con una breve richiesta che consuma token, cioè i pezzetti di testo con cui i servizi misurano l’uso. Con GitHub Copilot lo fa, quando c’è, un modello già compreso nel piano.

![Il menu per migliorare o riformulare una bozza prima di inviarla](images/readme-improve.png)

## I file si aprono nell’app

Premi un documento creato dall’agente per aprirlo in OpenComputer. I link si aprono nel browser, le cartelle nel gestore dei file. Sfoglia le pagine di un PDF, leggi tabelle, codice e Markdown formattati, oppure riproduci audio e video con i rispettivi comandi. Di un documento Word, Excel o PowerPoint vedi il testo e le tabelle. Le frecce passano da un file all’altro senza tornare al messaggio. Nella scheda dei file, una cartella scritta in modo relativo, come `allegati`, apre il documento dalla cartella di lavoro della chat; se il file non c’è, l’app lo dice.

![Una tabella CSV aperta nel visualizzatore, con fornitore, importo e consegna](images/readme-files.png)

## Il codice di OpenComputer

OpenComputer implementa in JavaScript e CSS l’interfaccia, la formattazione Markdown, i grafici e il funzionamento dell’agente. Il motore disegna anche gli schemi scritti nella sintassi di Mermaid con codice proprio.

- **L’agente.** Il ciclo, gli strumenti (comandi, file, documenti Word, Excel e PowerPoint, Git, ricerca sul web, pagine, PDF, fotogrammi dei video), le schede di approvazione e le tre modalità di permesso.
- **Il motore dei disegni.** Legge quello che scrive un modello, lo dispone e lo disegna. Ci sono 53 tipi di disegno, dagli schemi di flusso e dalle curve di addestramento a una giornata di pasti e al percorso di un viaggio. Ogni disegno risponde al puntatore e si può modificare dove sta.
- **Il browser.** L’agente vede una pagina come testo con elementi numerati, muove il proprio cursore, clicca, scrive e legge, in un pannello che condivide con te.
- **Il testo.** Il renderer Markdown che disegna una risposta mentre viene ancora scritta, l’evidenziatore del codice e la matematica.
- **L’interfaccia.** Ogni controllo, il suo movimento e il suo vetro.

L’app poggia su tre cose. Electron le dà una finestra, l’SDK ufficiale di Anthropic parla con Claude, e ONNX Runtime, con un tokenizer di Hugging Face, fa girare il piccolo modello che trova le chat dal loro significato. Il visualizzatore PDF e l’evidenziatore del codice usano librerie incluse nell’app.

## Mostra quello che spiega

Chiedi come funziona qualcosa e la risposta può mostrare l’insieme in uno schema, gli andamenti in un grafico e i numeri importanti in riquadri. Il motore conosce più di cinquanta tipi di disegno, da una giornata di pasti e dall’itinerario di un viaggio ai grafici della fisica e di altre scienze. Nell’immagine in alto, uno schema segue una ricerca attraverso un indice e un grafico confronta quante righe si leggono in un esempio illustrativo. Qui sotto, lo schema della pioggia segue tre passaggi. Il sole scalda l’acqua, il vapore sale e forma le nuvole, poi le gocce diventano abbastanza pesanti da cadere.

![Una chat spiega come si forma la pioggia con uno schema in tre passaggi](images/readme-visualization.png)

## Uno schema con il dettaglio dentro

Un blocco porta il suo nome e una riga su che cosa vi accade. Le fasi stanno in gruppi, e un processo che si ripete si chiude ad anello.

## Disegni fatti per la materia

Cibo, ricette, documenti, partite, lingue, configurazioni di PC, impostazioni di dispositivi e viaggi hanno disegni propri. Una giornata di pasti è un anello di calorie con proteine, grassi e carboidrati rispetto all’obiettivo.

Un viaggio è un percorso con le sue tappe, e le parole da imparare arrivano con la pronuncia scritta e un esempio.

## Cambia il disegno dove sta

Apri un disegno per cambiare la disposizione, i blocchi e le frecce in una tabella, oppure modifica il sorgente. Il disegno ti segue mentre scrivi.

## Il codice, passo per passo

Puoi seguire un programma riga per riga. Vedi quale riga è in esecuzione, come si legge e come si calcola, e il valore di ogni variabile. Con «Indovina» puoi anticipare il risultato del prossimo passaggio.

![Un ciclo spiegato riga per riga, con i valori delle variabili e il totale](images/readme-code.png)

## Foto e video nella risposta

Quando una cosa si vede meglio di come si racconta, per esempio un piatto, un posto o un gioco, l’agente cerca da solo immagini e video. Le immagini stanno in una pila da sfogliare, ognuna con la pagina da cui viene. Un video è una scheda con anteprima, nome e durata, e un clic lo apre nel tuo browser.

## Un piano che controlla il lavoro

Dai all’agente un obiettivo con più parti e si costruisce un piano da solo. I passi restano in cima alla chat mentre lavora, e ogni passo concluso dice che cosa ha dimostrato che fosse fatto. Quando l’agente si dichiara pronto a finire e restano passi aperti, OpenComputer può rimandarlo a completarli fino a due volte nella stessa risposta.

Prima di chiudere un passo, OpenComputer verifica le prove disponibili. Dopo una modifica al codice può controllare l’esito di test, compilazioni o controlli automatici sul codice. Può anche rileggere i documenti per confrontarli con la richiesta, verificare le pagine alle larghezze di un telefono e di un computer, e controllare fonti e citazioni. Se un controllo fallisce, il passo resta aperto. Quando un passo può essere accettato solo sulla parola dell’agente, un segno di spunta vuoto lo dice chiaramente. Questi controlli rendono più difficile dichiarare fatto un lavoro senza prove, ma non possono garantire che ogni risultato sia giusto.

![Il piano in cima alla chat, con un passo fatto, uno in corso e uno da fare](images/readme-plan.png)

## Un browser con il suo cursore

OpenComputer ha un browser integrato e lo guida da solo. Apre una pagina, muove il proprio cursore, clicca, scrive e vede che cosa c’è sullo schermo. Il pannello sta a destra della chat. Chiudilo e l’agente continua a lavorare. Con «Prendi il controllo» guidi tu. Con «Restituisci» riprende l’agente.

## Lavora nei tuoi account

Quando accedi a un sito nel browser integrato, l’agente può lavorare nel tuo account con gli strumenti già inclusi nell’app. Puoi chiedergli, per esempio, di aprire il tuo account Reddit, dirti quante visualizzazioni hanno gli ultimi tre post e leggere i commenti per raccogliere suggerimenti e problemi segnalati.

![Una conversazione accanto al catalogo di una biblioteca aperto nel browser integrato](images/readme-browser.png)

## Routine, senza doverle nominare

Se chiedi di controllare ogni mattina, di ricordarti qualcosa alle 19 o di avvisarti quando un prezzo scende, l’agente capisce che serve una routine e la imposta. Una routine può girare una volta o ripetersi, fare il lavoro mentre sei via e dirti che cosa ha trovato. OpenComputer resta nell’area di notifica quando chiudi la finestra (su Mac, nella barra dei menu), così le routine girano anche allora. Girano finché l’app è in esecuzione.

Il calendario piccolo mostra il mese, gli eventi di oggi e i promemoria da spuntare accanto alla chat. Si apre da «Calendario» nella barra laterale, e un pulsante porta al calendario completo.

![Il calendario piccolo con il mese, gli eventi di oggi e i promemoria](images/readme-calendar-peek.png)

## Note che tiene d’occhio

Per tornare su qualcosa al momento giusto, puoi chiedere all’agente di ricordarti dei test quando il design è pronto. L’agente la mette nel blocco note accanto alla chat e la tiene a mente. Quando quel momento arriva, la nota sale da sola e chiede se occuparsene adesso. L’agente non agisce su una nota senza il tuo via libera. Le note aspettano un momento della conversazione. Le routine gestiscono i compiti a orario, ricorrenti o in background.

## Memoria per il lavoro lungo

OpenComputer combina più tipi di memoria. Ogni chat ha un registro privato e datato con decisioni, scoperte, preferenze per il compito e dettagli da tenere. Una memoria condivisa a parte tiene quello che vale tra le chat, come chi sei e come preferisci le risposte. L’agente tiene questi registri mentre lavori. La memoria condivisa puoi leggerla, modificarla o spegnerla in **Impostazioni → Memoria**. Un progetto può avere istruzioni proprie in un file `AGENTS.md`.

Man mano che una chat cresce, OpenComputer compatta la conversazione in un riassunto che scorre, tenendo gli scambi più recenti e il registro privato della chat. Riparte dal riassunto precedente invece di rileggere tutta la chat. Insieme, questi strati sono pensati per un lavoro che continua per mesi senza doversi portare dietro tutta la conversazione nella finestra del modello. Verifica i dettagli importanti, perché possono sfuggire anche dopo la compattazione.

## Skill

Una skill è un insieme di istruzioni riutilizzabili. OpenComputer capisce il formato aperto Agent Skills. Manda un link a una skill e aggiungila dopo averne rivisto la scheda, che dice quanti file e quanti programmi contiene. Puoi leggerli in «Cosa contiene». L’agente può poi sceglierla quando il lavoro lo richiede, oppure la scegli tu con `/nome`. Le skill sono nella barra laterale e si usano in tutte le chat dell’agente.

![La scheda Aggiungi la skill con il riepilogo del contenuto e il pulsante per aggiungerla](images/readme-skill.png)

## Trova o biforca una chat

La lente, o `Ctrl+K` (`⌘K` su Mac), apre una ricerca in mezzo alla chat. Scrivi quello che ricordi, e la ricerca guarda nei nomi delle chat e dentro le chat. Quello che trova si apre nel punto giusto. In modalità Chat, quando le conversazioni sono più di quindici, «Tutte le chat» apre l’elenco completo con una ricerca sua.

La ricerca per significato si accende proprio lì. Per esempio, «tornavo a casa» può trovare una chat in cui avevi scritto «ho preso l’ultimo treno». Il piccolo modello che serve, [Granite Embedding 97M Multilingual R2](https://huggingface.co/ibm-granite/granite-embedding-97m-multilingual-r2), si scarica da Hugging Face una volta sola, 124 MB, solo quando premi «Attiva», e lavora sul tuo computer. La ricerca avviene sul computer ed esclude le chat protette da password.

![La ricerca delle chat con le righe in cui è stata trovata una parola](images/readme-search.png)

Per esplorare un’altra direzione, biforca una conversazione da un messaggio («Biforca da qui») o dal suo menu («Biforca la chat»). La nuova chat continua da quel punto e conserva note, mini chat, cartella e password. L’originale resta disponibile. Dallo stesso menu, «Passa ad Agente» e «Passa a Chat» cambiano modalità senza perdere la conversazione. Quando per un compito va meglio l’altra modalità, una scheda nella chat può proporti di cambiarla; il messaggio lo invii tu.

Una chat può anche cambiare cartella. Portala lì dalla sua riga, oppure premi «In una cartella…» nel suo menu. Si sposta solo la chat. I file restano dove sono, e il suo agente viene a sapere in quale cartella lavora adesso.

## Chat rapida, da qualsiasi punto

Premi `Alt+Spazio` (`⌥ Spazio` su Mac), o la combinazione scelta nelle impostazioni, e una chat piccola sale sopra quello che c’è sullo schermo. Compare prima il campo del messaggio, poi il resto della finestra. L’agente è completo e puoi usarlo ovunque. Scrivi la domanda, leggi la risposta e premi `Esc` per chiudere. Ha un modello e un impegno suoi, cerca sul web e contrassegna le sue conversazioni con un fulmine nell’elenco. Le frecce in alto aprono la chat nell’app. Quando usa il browser, un’anteprima dal vivo compare nella chat, e un clic apre la pagina nella finestra principale.

Se chiudi la chat rapida mentre l’agente è al lavoro, continua e segnala nell’elenco quando la risposta è pronta. La finestra principale può restare chiusa. Quando la chat rapida è chiusa e non ci sono compiti in corso, va in pausa.

![La chat rapida con la mascotte computer e il campo del messaggio](images/readme-quick.png)

## Mini chat, con un agente suo

Apri la mini chat sopra la conversazione e fai la seconda domanda che hai in mente. Puoi trascinarla dalla barra in alto e ridimensionarla tirando l’arco nell’angolo, mentre la chat principale resta utilizzabile. Il suo agente vede la cronologia della chat principale e può lavorare in parallelo, con una propria scheda del browser. Chiudi una mini chat al lavoro e il suo agente va avanti da solo e finisce il compito. In modalità Chat anche la mini chat è una chat semplice, con la ricerca sul web.

![La mini chat sopra la conversazione principale, con il browser accanto](images/readme-mini.png)

## Quanto costa una chat

Il pulsante sotto l’elenco delle chat mostra il servizio in uso. Quando il servizio comunica il limite, vedi quanto ne hai consumato e quando si rinnova. Premilo per vedere gli altri servizi e gli ultimi sette giorni. «Statistiche della chat», nel menu **+**, mostra quanti token ha usato la chat. Vedi il conteggio per risposta e per modello, quanti token sono stati riutilizzati dalla cache e quanto spazio resta nella finestra di contesto. «Compatta la chat», accanto, libera il contesto di una conversazione lunga, e l’app lo fa da sola prima che la finestra del modello si riempia. I consumi di oggi, di 7 e di 30 giorni sono in **Impostazioni → Utilizzo**, e il conteggio resta su questo computer.

![Il riquadro dei consumi aperto sopra il suo pulsante, con ChatGPT, Anthropic e Grok](images/readme-usage.png)

## Mostragli una foto, un video, un PDF

Foto, video e file si allegano dal menu **+** o con un trascinamento. Un video arriva come una foto. Un modello che accetta i video riceve il file stesso, fino a 20 MB; con gli altri l’agente lo guarda fotogramma per fotogramma. Un PDF è letto come testo, e le sue pagine con foto, grafici, formule o scansioni sono guardate come immagini. L’agente legge e scrive anche documenti Word (`.docx`), fogli Excel (`.xlsx`) e presentazioni PowerPoint (`.pptx`), senza Microsoft Office installato.

Per segnare una foto prima di inviarla, premi «Annota», cerchia un punto e scrivi che cosa farne. Puoi segnarne più di uno e rivederli prima di premere «Fatto». Il modello riceve la foto con i segni e il testo delle note. Se scegli un modello che non legge le immagini, un avviso sopra il campo te lo dice prima dell’invio.

![Due aree di una foto segnate, con le note elencate a destra](images/readme-photo-notes.png)

## Dillo una volta, per ogni chat

L’app parla italiano, inglese, francese, portoghese, russo, ucraino e cinese, e la lingua si sceglie in **Impostazioni → Generali**. Lì scrivi anche come vuoi ricevere le risposte e che cosa l’app deve sapere di te. Puoi aggiungere file da tenere a portata di mano, per esempio appunti, una guida di stile o un CV. Ogni chat li riceve, e una chat lunga li conserva anche dopo essere stata compattata.

In **Impostazioni → Memoria** c’è tutto quello che OpenComputer ha ricordato di te, da leggere e da cambiare, da aggiungere o togliere, o da spegnere.

![Le impostazioni generali con la lingua, le istruzioni e i file per tutte le chat](images/readme-general.png)

## Un compositore che ti aiuta a scrivere

Dopo una risposta, OpenComputer può suggerire il tuo prossimo messaggio. Premi `Tab` o la freccia destra per metterlo nel campo, dove puoi cambiarlo prima di inviarlo. Niente viene inviato da solo. La previsione è accesa dall’inizio, e ognuna è una breve richiesta che consuma token. Si spegne in **Impostazioni → Composizione**, alla voce «Previsione dei messaggi».

Quello che scrivi mentre l’agente lavora aspetta in coda. Con «Invia ora» l’agente lo legge subito, e il comando o la chiamata MCP già partiti arrivano in fondo. Il pulsante rosso «Ferma» interrompe il lavoro.

Da **Impostazioni → Composizione** puoi disattivare anche **Idee in una nuova chat**. Con memoria attiva e almeno due ricordi, OpenComputer può chiedere al solo modello della chat idee basate sulla memoria salvata, con un tentativo per profilo per giorno di calendario locale. Se il servizio risponde con un errore, l’app non ripete la richiesta e il tentativo del giorno è usato. Solo se il servizio rifiuta un’opzione, la richiesta riparte una volta senza quell’opzione, verso lo stesso modello. Se hai chat protette da password, o se manca un modello valido, restano le idee dell’app.

![Le impostazioni di Composizione con la previsione del prossimo messaggio](images/readme-composer.png)

## Rendilo tuo

In **Impostazioni → Aspetto** trovi **OpenComputer**, il tema che segue l’aspetto chiaro o scuro del sistema, oltre a Chiaro, Scuro e Sistema. Una nuova installazione parte con il tema OpenComputer e in Chat. Chi aggiorna ritrova il proprio tema. OpenComputer resta disponibile come scelta anche dopo che hai personalizzato l’aspetto.

Puoi cambiare la dimensione dell’interfaccia, il colore dei tuoi messaggi, il fondo, la trama della chat e aggiungere un’immagine. Ogni tema conserva le sue scelte. Dietro la barra laterale ci sono dieci tessuti animati. Pietra, Foschia, Rosa gesso, Salvia e Tortora sono chiari. Oceano, Duna, Crepuscolo, Seta e Aurora sono scuri.

![Le impostazioni di Aspetto con colori, sfondi, trame e sfondi animati](images/readme-appearance.png)

![Una chat in tema chiaro con sfondo verde tenue, trama a rilievo e sfondo animato Pietra nella barra laterale](images/readme-light.png)

## Tre modi per far agire

**Chiedi** aspetta l’approvazione prima di comandi, modifiche ai file e web. **Auto** prosegue con i passaggi ordinari, anche nella cartella del progetto, e chiede conferma per quelli che riconosce come rischiosi. **Accesso completo** esegue questi passaggi senza chiedere.

In **Auto** i passi dubbi li controlla il modello della chat, con una breve richiesta che consuma token. Se spegni questa verifica in **Impostazioni → Generali**, alla voce «Controllo dei passaggi in modalità Auto», i passi dubbi vengono chiesti a te.

Alcune azioni in **Auto** richiedono sempre la tua conferma, anche quando una regola o un plugin le permetterebbe. Per esempio, l’agente deve chiederti il permesso nei seguenti casi.

- premere un pulsante che compra, invia o elimina qualcosa, riconosciuto dal suo nome nelle sette lingue dell’app
- caricare un file su un sito
- inviare modifiche con Git
- usare i permessi di amministratore
- aprire file con chiavi e password, come `.env` o quelli nella cartella `.ssh`

Auto non riconosce ogni rischio. Per acquisti, invii e dati delicati scegli **Chiedi**.

## Scegli il modello

Scegli tra i modelli disponibili tramite i provider collegati. Nel selettore i servizi stanno a sinistra e i loro modelli a destra. La stella accanto a un nome tiene il modello tra i preferiti, in un elenco a parte sopra tutti i servizi. Puoi anche collegare un server di modelli locale come Ollama, LM Studio o llama.cpp, o un’API compatibile con OpenAI. I modelli mostrati dipendono da quello che offre il provider o il server. I modelli locali che possono leggere immagini le ricevono anche quando il loro server omette di dichiarare la capacità. Se non hai ancora collegato niente, «Collega un modello per iniziare» ti porta alla configurazione.

![Il selettore a due colonne con i servizi a sinistra e i modelli a destra](images/readme-model-picker.png)

Quando qualcosa ferma la risposta, una riga dice che cosa è successo e offre la via d’uscita. Se il saldo è finito o le richieste sono troppe trovi «Cambia modello» e «Riprova», se la chiave non va bene «Impostazioni». Se cade la connessione, un conto alla rovescia porta al tentativo successivo e «Riprova ora» lo anticipa. Anche una chat lunga può passare a un altro modello, purché ci entri.

![La riga di arresto per il credito esaurito su DeepSeek, con i pulsanti Cambia modello e Riprova](images/readme-stop-line.png)

## La chiave resta su questo computer

OpenComputer lavora con ChatGPT, OpenAI, Claude, Grok, DeepSeek e OpenRouter. Accedi con il tuo account ChatGPT o Grok, oppure collega OpenAI, Claude (Anthropic), xAI, DeepSeek e OpenRouter con una chiave API. L’accesso a Grok è in beta, ed è xAI a decidere quali piani funzionano in altre app. Puoi collegare anche gli altri servizi della griglia.

- **OpenCode Go, OpenCode, Hugging Face, fal.ai, Replicate, Google Gemini, ElevenLabs e Suno** si collegano con una chiave o un token. Per Suno puoi indicare anche l’indirizzo del gateway.
- **GitHub Copilot** usa la CLI ufficiale. Puoi accedere con `copilot login` o usare un token GitHub.
- Per **modelli locali e API personalizzate compatibili con OpenAI** inserisci il loro indirizzo. Per l’API la chiave è facoltativa.

![Le prime righe della griglia dei servizi che si possono collegare](images/readme-providers.png)

Chiavi e accessi restano solo sulla tua macchina, cifrati dal sistema operativo quando la cifratura è disponibile, e l’elenco dei modelli arriva da ogni provider. Puoi proteggere qualsiasi chat con una password. Il contenuto viene cifrato sul tuo computer. Il titolo rimane leggibile nei dati locali dell’app. Se dimentichi la password, la chat non si può recuperare.

## Che cosa conta OpenComputer

I contatori di token e costo sono locali. Li trovi nel menu della chat e in **Impostazioni → Utilizzo**. OpenComputer non invia statistiche d’uso.

## Si apre con il computer

All’avvio compare una di sette frasi su un’idea, un modello e un computer. I segni fra le parole si raccolgono nella mascotte. Il computer prende il nome OpenComputer e raggiunge la chat. Con la riduzione del movimento attiva l’app apre direttamente la chat.

Hugging Face, Claude, Anthropic, Grok e xAI sono marchi dei rispettivi titolari. OpenComputer non è affiliato a questi servizi. Le fonti dei marchi sono elencate in [`brands/SOURCES.txt`](brands/SOURCES.txt).

![La mascotte computer e il campo del messaggio in una nuova chat](images/readme-welcome.png)

## Compilalo tu

Lo stesso codice gira su Windows, macOS e Linux. Serve Node.js 22.12 o più recente.

Su macOS e Linux:

```sh
export ONNXRUNTIME_NODE_INSTALL=skip
npm ci
npm start
```

Su Windows, in PowerShell:

```powershell
$env:ONNXRUNTIME_NODE_INSTALL = 'skip'
npm ci
npm start
```

`npm start` avvia l’app direttamente dal codice. Per creare un installer, esegui sul tuo sistema il comando corrispondente.

- Su **Windows x64**, `npm run dist` crea `dist/OpenComputer-<versione>-Setup.exe`
- Su **macOS**, `npm run dist:mac` crea `dist/OpenComputer-<versione>-mac.dmg`
- Su **Linux**, `npm run dist:linux` crea `dist/OpenComputer-<versione>-linux.tar.gz`

Per compilare i pacchetti Mac e Linux su GitHub, crea una copia del repository con Fork, attiva le Actions, apri **Build** e premi **Run workflow**. I file compaiono nella pagina di quell’esecuzione.

## Sostieni il progetto

OpenComputer è gratuito. Una segnalazione riproducibile, una correzione o un contributo alla documentazione aiutano a migliorare le prossime versioni. Per partecipare usa le [segnalazioni del progetto](https://github.com/Alexmen97/OpenComputer/issues).

## Ringraziamenti

Grazie a chi ha segnalato problemi nell’app, nella gestione delle chiavi e nel browser, e a chi ha provato la chat rapida, confrontato strumenti per i documenti o proposto correzioni. Leggere il codice, riprodurre un difetto e spiegare come si presenta è un contributo al progetto.

## Chi usa il nome OpenComputer

Se il nome del tuo progetto include OpenComputer, per esempio `opencomputer-dashboard` o `opencomputer-mobile`, indica nel README chi lo ha creato e che il progetto è indipendente da OpenComputer e dal suo autore.

## Licenza

OpenComputer è distribuito con [licenza MIT](LICENSE), che riporta gli avvisi di copyright. Il carattere **Allo** di **Josh Puckett** è distribuito con [SIL Open Font License 1.1](fonts/OFL.txt). In **Impostazioni → Informazioni** trovi la versione e l’autore di OpenComputer, **Alessandro Striano**.
