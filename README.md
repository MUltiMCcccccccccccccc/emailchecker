# MailSort — Sortator Rapid de Mailuri

Aplicație web locală (fără dependențe externe) pentru sortarea, clasificarea și filtrarea mailurilor din fișiere `.eml`, `.mbox`, `.csv` și `.json`.

## Cum o pornești din VS Code

1. Deschide folderul `mail-sorter` în VS Code (`File -> Open Folder...`).
2. Apasă **`Ctrl + Shift + B`** (rulează task-ul implicit `Pornește MailSort (Browser)`).
3. Browserul se va deschide automat la `http://localhost:8080`.
   *(Alternativ, poți da click dreapta pe `index.html` -> **Open with Live Server** dacă ai extensia Live Server).*

## Funcționalități

- **Import rapid**: Drag & drop, selecție multiplă de fișiere (`.eml`, `.mbox`, `.csv`, `.json`) sau încărcare de folder întreg.
- **Sortare automată pe categorii**: `Urgent`, `Facturi & Plăți`, `Muncă & Proiecte`, `Notificări`, `Promoții`, `Personal`, `Altele`.
- **Reguli personalizabile**: Adaugă sau modifică reguli după cuvinte cheie și câmp (`Expeditor`, `Subiect`, `Conținut`, `Oriunde`).
- **Filtrare și căutare**: Căutare instant, sortare după dată / prioritate / expeditor / subiect / categorie, filtru atașamente.
- **Export**: Descarcă lista sortată în format **CSV** sau **JSON**.
