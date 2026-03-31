// Dienstreglement der Armee (DRA) — Reglement 51.002 d
// Stand: 01.01.2022
// Quelle: VBS/DDPS Schweizer Armee
const DRA_CONTENT = `
DIENSTREGLEMENT DER ARMEE (DRA) — Reglement 51.002 d
Gültig ab 01.01.1995, Stand am 01.01.2022

=== 1. KAPITEL: EINLEITUNG ===
Ziff. 1 Zweck: Das DR legt allgemeine Grundsätze für Führung, Ausbildung, Erziehung und Dienstbetrieb fest; umschreibt Rechte und Pflichten der Angehörigen der Armee.
Ziff. 2 Geltungsbereich: Verbindlich für alle AdA während Dienstzeit sowie Stellungspflichtige während Rekrutierung. Gilt ausserhalb der Dienstzeit wenn Uniform getragen wird oder dienstliche Pflichten zu erfüllen sind.
Ziff. 3 Begriffe: Angehöriger der Armee (AdA) = wer ausgehoben und diensttauglich erklärt ist bis zur Entlassung. Dienstarten: Ausbildungsdienst, Friedensförderungsdienst, Assistenzdienst, Aktivdienst. Dienstzeit beginnt mit Einrückungsreise, endet mit Entlassungsreise.

=== 2. KAPITEL: GRUNDLAGEN ===
Ziff. 4 Aufgaben der Armee: Beitrag zu Frieden, Landesverteidigung, Wahrung Lufthoheit, Unterstützung ziviler Behörden im Inland/Ausland, Friedensförderung.
Ziff. 6 Unterstellung: Armee ist der zivilen Gewalt unterstellt. Oberste Behörde = Bundesrat.
Ziff. 7-8 Vereidigung/Eid: «Ich schwöre/gelobe der Eidgenossenschaft zu dienen, Recht und Freiheit zu verteidigen, Pflichten auch unter Einsatz des Lebens zu erfüllen, der Truppe treu zu bleiben und Kriegsvölkerrecht einzuhalten.»

=== 3. KAPITEL: FÜHRUNG ===
Ziff. 9 Führung: Das Handeln der Unterstellten auf Erreichen eines Ziels ausrichten.
Ziff. 10 Führen durch Auftrag: Vorgesetzte bestimmen Ziele, lassen Unterstellten grösstmögliche Handlungsfreiheit.
Ziff. 11 Mitdenken und Engagement: Von Unterstellten wird aktives Mitdenken und Bereitschaft zu selbständigem Handeln verlangt.
Ziff. 12 Verantwortung: Vorgesetzter trägt Verantwortung für lage- und zeitgerechte Aufträge, für Wohl und Schutz seiner Unterstellten.
Ziff. 13 Disziplin: Persönliche Interessen zurückstellen zugunsten des Ganzen.
Ziff. 14 Information: Vorgesetzter nutzt jede Gelegenheit zur Information. Unterstellte informieren von sich aus den Vorgesetzten.
Ziff. 15 Kommunikation: Regelmässige Kommunikation schafft Vertrauen.
Ziff. 16 Vorbild: Autorität erwächst aus fachlicher und persönlicher Glaubwürdigkeit.
Ziff. 17 Zusammenhalt und Leistung: Gegenseitige Achtung und Vertrauen.
Ziff. 18 Hierarchie der Verbände (aufsteigend): Trupp, Gruppe, Zug, Einheit (Kp/Bttr/Kol/Staffel), Truppenkörper (Bat/Abt/Geschwader), Grosser Verband (Brigade/Div).
Ziff. 19 Kommandoordnung: Regelt Unterstellungen.
Ziff. 20 Dienstweg: Verbindet Kommandostufen ohne eine zu übergehen. Befehle, Meldungen, Anträge auf Dienstweg.
Ziff. 21 Befehl und Gehorsam: Unterstellte zu Gehorsam verpflichtet. Wenn neuer Befehl früherem widerspricht → auf Widerspruch aufmerksam machen, aber neuen Befehl ausführen. Bei Umständen die sich wesentlich geändert haben und Verbindung unterbrochen → vom Befehl abweichen erlaubt, aber nach Absicht des Vorgesetzten handeln.
Ziff. 22 Rangordnung und Grade:
  Mannschaft: Rekrut, Soldat, Gefreiter, Obergefreiter
  Unteroffiziere: Korporal, Wachtmeister, Oberwachtmeister, Feldweibel, Fourier, Hauptfeldweibel, Adjutant-UOf, Stabsadjutant, Hauptadjutant, Chefadjutant
  Offiziere: Leutnant, Oberleutnant, Hauptmann, Major, Oberstleutnant, Oberst, Brigadier, Divisionär, Korpskommandant, General
Ziff. 23 Unteroffiziere: Gruppenführer ab Wachtmeister. Eigene Kompetenz- und Verantwortungsbereiche.
Ziff. 24 Offiziere: Führungsverantwortung ab Stufe Zug.
Ziff. 25 Kommandanten: Führen ab Stufe Einheit. Verantwortlich für Grund- und Einsatzbereitschaft. Verfügen über Disziplinarstrafgewalt.
Ziff. 29 Einheit und Kader:
  Korporale: Gruppenführer in Fachdienstbereichen
  Wachtmeister: Gruppenführer, verantwortlich für Gruppe
  Oberwachtmeister: Zugführer-Stellvertreter
  Feldweibel: Technische UOf und Spezialisten
  Fourier: Leitet Kommissariatsdienst (Rechnungswesen, Truppenhaushalt, Unterkunftswesen)
  Hauptfeldweibel: Leitet wichtige Bereiche Dienstbetrieb (Bestände, Innerer Dienst, Material, Unterkunft)

=== 4. KAPITEL: MILITÄRISCHE AUSBILDUNG UND ERZIEHUNG ===
Ziff. 32 Ziel: Fähigkeit zur Auftragserfüllung im Krieg und Krisensituationen.
Ziff. 33 Ausbildung fördert: Disziplin + Initiative, Einordnung/Zusammenarbeit, Durchhaltevermögen.
Ziff. 35 Ausbildung in den Diensten: RS+KS = Grundausbildung. WK = Auffrischung, Schwergewicht Verbandsübungen.
Ziff. 36 Ausbildungsverantwortung: In RS/KS = Berufsoffiziere und Berufsunteroffiziere. In WK = Milizkader.
Ziff. 37 Ausbildungserfolg: Klare Ziele, Eigenverantwortung, intensives Training, Drill wo reflexartiges Verhalten nötig.

=== 5. KAPITEL: DIENSTBETRIEB ===
Ziff. 42 Unterkunft und Verpflegung: Kasernen, Kantonnementen, Biwaks. Kader und Mannschaft getrennt untergebracht, Frauen und Männer getrennt.
Ziff. 43 Ausgangsrayon: Kommandant kann Rayon festlegen, darf nicht ohne Bewilligung verlassen werden.
Ziff. 44-46 Arbeitsprogramm, Allg. Tagesordnung, Tagesbefehl: Regeln Ablauf des Dienstes.
Ziff. 47 Dienstzeit: Arbeitszeit beginnt mit Tagwache, endet mit Hauptverlesen. Ruhezeit dient Erholung. Freizeit = Ausgang und Urlaub.
Ziff. 48 Antrittsverlesen: Bestandeskontrolle, einsatzbereite Einheit wird gemeldet.
Ziff. 49-51 Retablierung: Parkdienst (Waffen, Fahrzeuge, Material) + Innerer Dienst (pers. Ausrüstung, Körperpflege, Reinigung Unterkunft).
Ziff. 52 Hauptverlesen: Tagesarbeit abgeschlossen und retabliert.
Ziff. 53 Ausgang: Kader = zeitlich unbeschränkt (Einschränkungen durch Kdt). Im Ausgang = Ausgangsuniform. Private Motorfahrzeuge verboten (Kdt kann Ausnahmen bewilligen). Örtliche Polizeistunde einzuhalten.
Ziff. 54 Abendverlesen: Beendet Arbeitstag und Ausgang für Rekruten, Soldaten, Gefreite, Obergefr (sofern nicht Kader). Danach Unterkunft nicht ohne Bewilligung verlassen.
Ziff. 55 Urlaub: Allg. Urlaub (>1 Tag, für Grossteil). Persönlicher Urlaub (auf Gesuch). Frei wählbarer Urlaub (max 2x24h pro Dienstleistung in RS).
Ziff. 55a Persönlicher Urlaub: Schriftliches begründetes Gesuch. Kdt bewilligt wenn militärische Leistungen und Dienstbetrieb es zulassen und privates Interesse überwiegt.
Ziff. 57 Sprache: Vorgesetzte bedienen sich der Muttersprache der Unterstellten.
Ziff. 58 Uniform und Auftreten: Uniform = Ausdruck Zugehörigkeit. Haare sauber und gepflegt, lange Haare nicht offen. Nicht vorschriftsmässige Uniformstücke verboten.
Ziff. 59 Gruss und Meldung: Wer Ranghöhere anspricht oder angesprochen wird, grüsst und meldet sich an. Grusspflicht gegenüber entfalteten Feldzeichen und bei Nationalhymnen.

=== 6. KAPITEL: SEELSORGE, GOTTESDIENST, BESTATTUNG ===
Ziff. 63 Achtung der Religionen: AdA respektieren Glauben anderer.
Ziff. 64 Seelsorge: Recht auf seelsorgerische Betreuung. Alle Konfessionen können sich an Armeeseelsorger wenden.
Ziff. 65 Gottesdienst: An Dienstsonntagen kann Truppe Gottesdienste halten. Wer weder Truppengottesdienst noch zivilen Gottesdienst besuchen will, wird dispensiert (kann aber zu Arbeit befohlen werden).
Ziff. 67 Soldatentestament: Nottestament vor 2 Zeugen errichtet, bei Gerichtsbehörde oder Offizier (mind. Hauptmannsgrad) hinterlegt.

=== 7. KAPITEL: POLIZEIBEFUGNISSE UND WACHTDIENST ===
Ziff. 70 Verhältnismässigkeit: Polizeiliche Zwangsmassnahmen nur soweit wie Bedeutung der zu schützenden Rechtsgüter rechtfertigt.
Ziff. 72 Schusswaffengebrauch: Nur als letztes Mittel. Erlaubt in Notwehr, Notstand, zur Erfüllung Schutz-/Bewachungsauftrag.
Ziff. 73 Wache: Schützt Truppe, Material, Einrichtungen vor Angriffen und Störungen.
Ziff. 74 Wache ist militärisches Polizeiorgan. Direkt dem Kdt unterstellt der Einsatzbefehl erlassen hat.
Ziff. 75 Einsatzbefehl Wachtdienst: Regelt Auftrag, Rechte und Pflichten. Jeder Angehörige muss ihn kennen.
Ziff. 76 Wachtvergehen wiegen besonders schwer.

=== 8. KAPITEL: RECHTE UND PFLICHTEN ===
Ziff. 77 Grundpflicht: Pflicht der Eidgenossenschaft zu dienen, Aufgaben nach besten Kräften zu erfüllen, Kameradschaft, Menschenrechte und Würde achten. Keine Diskriminierung.
Ziff. 78 Kriegsvölkerrecht: Must befolgt werden. Verboten: Unbeteiligte Zivilpersonen, Verwundete ausser Gefecht, Kriegsgefangene, Sanitätspersonal, Unterhändler angreifen.
Ziff. 79 Pflichten Vorgesetzte: Führen, Entscheidungen treffen, Aufträge erteilen, kontrollieren. Keine Befehle die Menschenwürde verletzen.
Ziff. 80 Gehorsam: Befehle vollständig, gewissenhaft, zeitgerecht ausführen. Befehl NICHT ausführen wenn erkennbar, dass er nach Gesetz oder Kriegsvölkerrecht strafbar ist.
Ziff. 80a Ausweispflicht: AdA weisen sich zu Beginn jedes Dienstes aus mit Marschbefehl, Dienstbüchlein, Erkennungsmarke und amtlichem Ausweis mit Foto.
Ziff. 81 Befolgung Dienstvorschriften: AdA beachten und befolgen Reglemente.
Ziff. 82 Kameradschaft: Unabhängig von Grad, politischer/religiöser Überzeugung, Alter, Geschlecht, Sprache, Herkunft.
Ziff. 83 Verschwiegenheit persönliche Daten: Wer aufgrund Funktion Kenntnisse über persönliche Angelegenheiten erlangt, ist zur Verschwiegenheit verpflichtet.
Ziff. 84 Dienstliche Geheimnisse: GEHEIM, VERTRAULICH, INTERN dürfen nicht weitergegeben werden. Auch nach Beendigung der Dienstpflicht.
Ziff. 86 Sorgfaltspflicht: Ausrüstung ist Eigentum des Bundes. Sorgfältig und sachgemäss damit umgehen. Sturmgewehr und Verschluss getrennt aufbewahren.
Ziff. 87 Haftung: Wer durch grobe Fahrlässigkeit oder Vorsatz Schaden verursacht, muss dafür aufkommen.
Ziff. 88 Gesundheit: AdA halten sich körperlich fit. Ansteckende Krankheiten dem Truppenarzt melden.
Ziff. 89 Pflichten ausser Dienst: Schiesspflicht (obligatorische Schiessübungen). Meldepflicht (Änderungen Adresse/Beruf innert 14 Tagen). Auslandurlaub einholen bei >12 Monate Ausland.

RECHTE:
Ziff. 93 Grund- und Freiheitsrechte: Stehen AdA auch im Militärdienst zu. Einschränkungen nur soweit Auftrag es erfordert.
Ziff. 94 Schutz der Persönlichkeit: Recht auf Achtung der Persönlichkeit und Wahrung der Privatsphäre. Persönliche Behältnisse werden respektiert.
Ziff. 95 Glaubensfreiheit: Gewährleistet, entbindet aber nicht von Dienstpflichten.
Ziff. 96 Meinungsfreiheit: AdA können Meinungen frei äussern inkl. zum Dienst und zur Armee. Verboten: politische Versammlungen/Kundgebungen/Propaganda während Arbeits-/Ruhezeit, im Gemeinschaftsbereich, in Uniform.
Ziff. 98 Recht auf Information: Über Armee, Dienstbetrieb, Ausbildungsziele, besondere Ereignisse, dienstliche Verwendung.
Ziff. 99 Anregungen zum Dienst: Recht, Vorgesetzten Anregungen zu unterbreiten.
Ziff. 100 Beratung und Betreuung: Seelsorgerisch, medizinisch, psychologisch, sozial. Direktkontakt mit Kdt, Truppenarzt, Armeeseelsorger, Sozialdienst möglich.
Ziff. 100a Vertrauensstelle der Armee: Unabhängig, weisungsungebunden, vertraulich.
Ziff. 101 Sold, Unterkunft, Verpflegung: AdA haben Anspruch darauf. Ausrüstung unentgeltlich. Erwerbsersatz. Militärversicherung bei Krankheit/Unfall in Dienstzeit. Kostenlose Beförderung mit öV.

RECHTSSCHUTZ:
Ziff. 102-103 Persönliche Unterredung und Aussprache mit Kdt: Erst persönliche Unterredung versuchen.
Ziff. 104 Dienstbeschwerde: Schriftlich möglich wenn man überzeugt ist, Unrecht getan worden zu sein.
Ziff. 106 Fristen: Im Dienst = 5 Tage, ausserhalb = 10 Tage ab Kenntnis.
Ziff. 107 Wirkung: Keine aufschiebende Wirkung. Wer Beschwerde erhebt, darf nicht bestraft oder benachteiligt werden.

=== 9. KAPITEL: MILITÄRSTRAFRECHT ===
Disziplinarstrafen: Verweis, Ausgangssperre (3-15 Tage), Disziplinarbusse (max 500 Fr. im Dienst, max 1000 Fr. ausser Dienst), Arrest (1-10 Tage).
Art. 180 Disziplinarfehler: Wer dienstlichen Pflichten zuwiderhandelt, öffentliches Ärgernis erregt, Grundregeln des Anstands verletzt oder groben Unfug treibt.
Art. 181 Strafbarkeit: Nur wer schuldhaft handelt (vorsätzlich oder fahrlässig).
Art. 182 Strafzumessung: Art und Mass nach Verschulden. Beweggründe, persönliche Verhältnisse, militärische Führung berücksichtigen.
Art. 186 Verweis: Förmliche Verwarnung, ausdrücklich als Strafe bezeichnen.
Art. 187 Ausgangssperre: 3-15 Tage, nur im Dienst. Kein Verlassen Unterkunftsbereich ausser Dienst. Keine Einschliessung.
Art. 188 Disziplinarbusse: Max 500 Fr. im Dienst, max 1000 Fr. ausser Dienst. Bei Nichtbezahlung: Umwandlung in Arrest (100 Fr. = 1 Tag).
Art. 190 Arrest: 1-10 Tage, Einzelhaft, kein Dienst. Täglich Körperpflege, ab 2. Tag 1h Aussenaufenthalt. Keine Besuche. Briefe erlaubt.
Art. 195 Zuständigkeit Disziplinarstrafgewalt: Unmittelbar vorgesetzter Truppenkommandant für im Dienst begangene Fehler.
Art. 197 Strafbefugnisse Einheitskommandant: Verweis, Ausgangssperre, Busse, Arrest bis 5 Tage.
Art. 206-209 Rechtsmittel: Disziplinarbeschwerde (24h im Dienst / 5 Tage ausserhalb). Hat aufschiebende Wirkung. Disziplinargerichtsbeschwerde ans Militärappellationsgericht bei Arrest oder Busse ≥300 Fr.

=== ANHANG 2: FRIEDENSFÖRDERUNGSDIENST ===
Freiwillig. Auf Basis UNO/OSZE-Mandat. Öffentlich-rechtlicher Vertrag. DR gilt sinngemäss. Gilt während ganzer Dauer des Dienstverhältnisses.
`;


// ─────────────────────────────────────────────────────────────────────────────
const BEKLEIDUNG_CONTENT = `
=== REGLEMENT 51.009 d — BEKLEIDUNG UND PACKUNGEN (Stand 01.03.2025) ===

TENÜS: Tenü A = Ausgangsanzug, Tenü B = Dienstanzug, Tenü C = Arbeitsanzug.
Tenü A: Veston/Blazer, Hose/Jupe, Hemd/Krawatte, Béret 95, Ausgangsschuhe. Wird getragen: Hauptverlesen, Ausgang, Urlaub, besondere Anlässe, Dienst-Rapporte ausserhalb FDT.
Tenü B: Tarnanzug, Béret 95, Militärschuhe. Wird getragen: Einrücken/Entlassung, Dienst-Rapporte während Dienstleistung.
Tenü C: Tarnanzug/Combinaison, Schirmmütze/Béret/Rollmütze/Helm. Wird getragen: Ausbildung, Gefecht, Wachtdienst.
Private Bekleidungsstücke und private Gegenstände (Messer, Etuis, Tools) dürfen bei keinem Tenü sichtbar sein. Ausnahme: Schuhwerk, diskrete Innenohr-Kopfhörer in Freizeit, Signalpfeifenschnüre.
Militärschuhe = Ordonnanzschuhe (Kampfstiefel, Schalenschuhe) ODER felddiensttaugliche schwarze/dunkelbraune Zivilschuhe.
Gradabzeichen Tenü A: auf Achselschlaufen. Tenü B/C: rechte Kragenspitze, Schirmmütze, Helmüberzug.
Namensschild: obligatorisch, nur Ordonnanznamensschild erlaubt.
Instandhaltung: Veston/Blazer/Hose/Béret 95 dürfen NICHT gewaschen werden (chemische Reinigung). Tarnanzug (Tenü B) darf vom AdA gewaschen werden.
Kälteschutzjacke darf nicht vom AdA gewaschen werden (nur chemisch reinigen/imprägnieren).
Kampfstiefel: täglich Fussbett entfernen, NIE auf Wärmequelle trocknen.

PACKUNGEN:
Gefechtspackung «normal» minimal: Grundtrageinheit + persönliche Bewaffnung + Helm.
Kampfrucksack enthält: C-Schutzanzug, Notwäsche (T-Shirt, Unterwäsche, Socken).
Packung Einrücken/Entlassung: darf mit öV versandt werden, NICHT die persönliche Waffe.
Gewichte (Mittelwerte): Gefechtspackung normal (inkl. 5 Mag) ≈ 7,6 kg; mit Kampfrucksack ≈ 15 kg; Packung Einrücken/Entlassung ≈ 41,1 kg.
`;

const STGW_CONTENT = `
=== REGLEMENT 53.096 d — 5,6 mm STURMGEWEHR 90 (Stand 01.05.2020) ===

TECHNISCHE DATEN: Kaliber 5,6 mm, Lauflänge 528 mm, Gewicht mit vollem Mag 4350 g, Mündungsgeschwindigkeit 905 m/s, Kadenz 600/900 Schuss/Min.
Sicherungshebelstellungen: S = gesichert, 1 = Einzelfeuer, 3 = Kurzfeuer (3-Schuss-Automatik), 20 = Seriefeuer.
Seriefeuersperre: weisser Punkt sichtbar = NUR Einzelfeuer/Doublette/rEF möglich. Weisser Punkt verdeckt = alle Feuerarten möglich. Bei Entlassung der Truppe muss Seriefeuersperre EINGESCHALTET sein.

4 SICHERHEITSGRUNDREGELN:
1. Alle Waffen immer als geladen betrachten.
2. Nie auf etwas richten, das man nicht treffen will.
3. Zeigefinger ausserhalb Abzugbügel solange Visier nicht auf Ziel gerichtet.
4. Seines Zieles sicher sein.

LADEN: Magazin einsetzen + Gegenbewegung → Ladebewegung → Ladekontrolle (Verschluss 2 cm zurück).
ENTLADEN: Magazin entfernen → Verschluss zurück + arretieren → Patronenlager visuell kontrollieren → Verschluss begleiten → in sichere Richtung abdrücken → sichern.
PERSÖNLICHE SICHERHEITSKONTROLLE (PSK): Verschluss 2 cm öffnen, Patronenlager und Magazin kontrollieren. Durchführen: wenn Waffe aufgenommen/weggelegt wird, Gefechtspausen, vor Stellungsbezug.
STÖRUNGSBEHEBUNG (vereinfacht — TAP-RACK): 1. Schlag auf Magazin. 2. Ladebewegung mit Auswurf. Bei wiederholten Störungen: Gasdüse schräg stellen.
Gasdüse senkrecht = Normalstellung. Gasdüse schräg = mehr Gas, bei Verschmutzung/Kälte/Vereisung.

PARKDIENST:
Tagesparkdienst (TPD): wenn nicht geschossen + Waffe trocken. Äusseres reinigen + leicht einfetten.
Grossparkdienst (GPD): nach jedem Schiessen, bei nasser Witterung, in Gefechtspausen, am Ende des Dienstes.

FEUERARTEN: Doublette (bis 50 m), Einzelfeuer (bis 300 m), rasches Einzelfeuer (bis 400 m, schlecht sichtbare Ziele), Kurzfeuer (urbanes Gelände/bewegliche Ziele), Seriefeuer (Massierungen, sekundäre Bedeutung).
Max 6 Magazine hintereinander verschiessen. Danach erst laden wenn Lauf von blosser Hand anfassbar.

SCHIESSEN AUF SCHIESSTAND: Vorher entladen, Seriefeuersperre einschalten, Verschluss öffnen + arretieren, Laufkontrolle. Im Stand: erst in Schiessstellung laden, vor Verlassen entladen. Gehörschutz mit Schale obligatorisch.

WAFFENTRAGARTEN: Hintergehängt (Lauf oben/unten), untergehängt, Patrouillenstellung (Lauf 45° zum Boden), Wartestellung (Waffe gesichert, Kolben auf Innenseite Arm), Einsatzstellung (Lauf 0,5 m Radius um Füsse), Kontaktstellung (entsichert, im Anschlag = Schiessstellung).
`;

module.exports = { DRA_CONTENT, BEKLEIDUNG_CONTENT, STGW_CONTENT };
