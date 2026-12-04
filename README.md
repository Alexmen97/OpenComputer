**Visualizza, esplora e impara in un modo nuovo, con OpenComputer.**

![La schermata iniziale di OpenComputer, con la mascotte computer e il campo del messaggio](images/readme-welcome.png)

# OpenComputer

![Versione](https://img.shields.io/badge/versione-1.6.0-6C7BFF) ![Licenza](https://img.shields.io/badge/licenza-MIT-2E7D32)

**v1.6.0 beta**

Novità di questa versione:
- Più modelli insieme in Chat: da due a quattro rispondono alla stessa domanda affiancati, ognuno con il proprio impegno e la propria finestra di contesto; si sceglie la risposta migliore e le altre spariscono.
- Unisci il meglio: un modello compone una sola risposta dalle parti più forti di tutte, disegni, grafici e widget compresi. Si possono marcare dei passaggi e la risposta si costruisce attorno a quelli.
- Confronta con…: sotto una risposta si chiede la stessa domanda a un altro modello e si tiene la risposta migliore.
- Il browser dentro la chat: quando l'agente lavora nel browser con il pannello chiuso, una finestra dal vivo nella chat mostra pagina, puntatore e clic; il browser si può prendere in mano e restituire.
- Correzioni: il menu di selezione si chiude con un clic accanto al testo; i widget non escono più dalle schede strette.

Gli installer per macOS e Windows si pubblicano nella pagina [Releases](https://github.com/Alexmen97/OpenComputer/releases); finché non ci sono, l'app si compila dai sorgenti (vedi in fondo).

OpenComputer è un agente desktop per macOS, Windows e Linux. Esegue comandi, modifica file, usa git e lavora sul web in un browser tutto suo. E mostra quello che spiega: grafici, schemi, foto e video stanno accanto al testo.

## Un agente fatto per visualizzare

Quando una cosa si capisce meglio vedendola che leggendola, la risposta arriva con un disegno accanto, e tutta l'app è costruita perché leggere e lavorare con i documenti sia comodo. Una chat nuova non richiede una cartella: si scrive e va in Chat, in cima alla lista, con una cartella propria per i file che l'agente produce. Una chat su un progetto vive nella cartella di quel progetto.

## Mostra quello che spiega

Chiedi come funziona qualcosa e la risposta arriva con i disegni: l'insieme come schema, l'andamento come grafico, i numeri importanti come riquadri. Il motore legge quello che scrive il modello lo dispone e lo disegna: schemi di flusso, curve, mappe, ricette, giornate di pasti, itinerari di viaggio. Un disegno è vivo: risponde al puntatore e si può modificare dove sta.

Un programma si può seguire riga per riga: la riga che gira, come si legge e come si calcola, cosa contiene ogni nome, con «Indovina» prima di un passaggio importante.

![Un programma spiegato riga per riga, con i valori delle variabili](images/readme-code.png)

## Più modelli insieme

In Chat, da due a quattro modelli rispondono alla stessa domanda affiancati. Ognuno ha il proprio impegno e la propria finestra di contesto, e ognuno compatta la conversazione per conto suo. Si sceglie la risposta da tenere e le altre spariscono; oppure si uniscono le parti migliori in una sola risposta, anche partendo dai passaggi che hai marcato.

![Due modelli che rispondono alla stessa domanda, affiancati](images/readme-models.png)

## Un piano che controlla il lavoro

Dai all'agente un obiettivo con più parti e si costruisce un piano da solo. I passi restano in cima alla chat mentre lavora, e ogni passo concluso dice cosa ha dimostrato che fosse fatto. L'agente non può chiudere finché restano passi aperti.

Prima che un passo si chiuda, OpenComputer controlla quello che può vedere: test, build o linter dopo le modifiche al codice; documenti riletti e confrontati con la richiesta; pagine a misura di telefono e di computer; fonti e citazioni nelle ricerche. Se un controllo fallisce, il passo resta aperto. Quando un passo può essere accettato solo sulla parola dell'agente, un segno vuoto lo dice chiaramente. Questi controlli rendono più difficile dichiarare fatto un lavoro senza prove, ma non possono garantire che ogni risultato sia giusto.

## Il browser dentro la chat

OpenComputer ha un browser integrato e lo guida da solo. Apre una pagina, muove il proprio cursore, clicca, scrive e vede cosa c'è sullo schermo. Il pannello sta a destra della chat; chiudilo e l'agente continua a lavorare. Con il pannello chiuso, una finestra dal vivo nella chat mostra la pagina, il puntatore e i clic: il browser si può prendere in mano e restituire.

Il pannello è connesso dove sei connesso tu, così l'agente lavora dentro i tuoi account e non solo sulle pagine aperte. Una richiesta può coprire un giro intero: apri il mio account, dimmi le visualizzazioni degli ultimi tre post, poi leggi i commenti e tira fuori quelli che contano.

## Regole, routine, note e memoria

- **Regole.** Dì a parole cosa ti preoccupa e l'app costruisce la regola; l'agente non può aggirarla. Si possono anche comporre a blocchi o importare hook scritti per altri agenti.
- **Routine.** «Controlla ogni mattina», «ricordami alle 19», «avvisami quando il prezzo scende»: l'agente capisce che serve una routine e la imposta. Gira anche con la finestra chiusa, finché l'app è in esecuzione.
- **Note.** «Quando il design è pronto, ricordami dei test»: la nota sta nel blocco note accanto alla chat e l'agente la riprende da solo al momento giusto, chiedendo se occuparsene.
- **Memoria.** Ogni chat ha un registro privato e datato di decisioni e dettagli; una memoria condivisa tiene quello che vale tra le chat. Si leggono, si modificano e si spengono dalle impostazioni.
- **Skill.** L'app capisce il formato aperto Agent Skills: incolli un link, rivedi la scheda e aggiungi la skill; l'agente la sceglie quando serve, oppure la richiami con `/nome`.

## Cerca o dirama una chat

La lente, o `Ctrl+K`, apre una ricerca in mezzo alla chat: digiti e le chat trovate compaiono sotto, ciascuna nella sua cartella. Per esplorare un'altra strada, dirama una conversazione da un messaggio o dal suo menu: la nuova chat riparte da lì senza cambiare l'originale, e porta con sé note, mini chat, cartella e password.

## Chat rapida e mini chat

Con `Alt+Spazio`, o la combinazione scelta nelle impostazioni, si apre una chat piccola sopra quello che c'è sullo schermo: è un agente completo, chiamato da qualsiasi punto. Chiedi, leggi la risposta, premi Esc. Sceglie da solo modello e impegno, cerca sul web e tiene le chat nella lista con un fulmine.

La mini chat si apre sopra la conversazione per la seconda domanda che hai in mente: si trascina dalla testa, si ridimensiona dall'arco nell'angolo e si continua a scrivere nella chat dietro. Dentro c'è un agente completo che vede la cronologia della chat principale e lavora in parallelo, nella propria scheda del browser.

## Impostazioni: lingua, istruzioni, memoria

L'app parla inglese, italiano, francese, portoghese, russo e cinese, e la lingua si sceglie da Impostazioni → Generali. Nella stessa pagina scrivi come rispondere e cosa sapere di te, e aggiungi i file che OpenComputer deve avere sempre a portata di mano: appunti, una guida di stile, un CV. Ogni chat li riceve, e una chat lunga li conserva anche dopo essere stata compattata.

![Impostazioni generali, con lingua, istruzioni e file per ogni chat](images/readme-general.png)

## Personalizza

Chiaro, scuro o il tema del sistema; la dimensione dell'interfaccia; il colore dei tuoi messaggi e dello sfondo della chat, ognuno con il proprio tema. Nulla viene scelto al posto tuo: finché non scegli, i temi restano come sono sempre stati.

![Aspetto: temi, colori dei messaggi, sfondi della chat](images/readme-appearance.png)

![La stessa conversazione con il tema chiaro](images/readme-light.png)

## Tre modi per far agire

**Chiedi** aspetta l'approvazione prima di comandi, modifiche ai file e web. **Auto** lavora dentro la cartella del progetto e chiede prima di un passo rischioso. **Accesso completo** non chiede.

## Scegli il modello

Scegli tra i modelli disponibili tramite i provider collegati: ChatGPT, OpenAI, Anthropic Claude, DeepSeek, OpenRouter, OpenCode, GitHub Copilot. Puoi anche collegare un server di modelli locale come Ollama o LM Studio, o un'API compatibile con OpenAI. I modelli mostrati dipendono da quello che offre il provider o il server.

![Impostazioni → Provider, con i servizi collegabili](images/readme-providers.png)

## Le chiavi restano su questo computer

OpenComputer funziona con ChatGPT, OpenAI, Claude, DeepSeek e OpenRouter: accedi con il tuo account ChatGPT, oppure collega OpenAI, Claude, DeepSeek e OpenRouter con una chiave API. Chiavi e accessi restano solo sulla tua macchina, cifrati dal sistema operativo, e la lista dei modelli arriva dal provider stesso. Qualsiasi chat si può chiudere con una password: è cifratura vera sul tuo computer, non una schermata di blocco.

## Si apre con il computer

L'app parte con una schermata propria: il computer attraversa la nebbia, poi compare il nome OpenComputer.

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

## Licenza

OpenComputer è distribuito con [licenza MIT](LICENSE).
