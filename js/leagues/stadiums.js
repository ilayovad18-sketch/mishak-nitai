// אצטדיוני הבית של עונת 2026-27 לפי טבלאות האצטדיונים בעמודי העונה בוויקיפדיה (נבדק 31.12.2026).
// [שם האצטדיון, קיבולת]. המראה התלת-ממדי במשחק הוא של המשחק, לפי גודל האצטדיון, ולא שחזור של המבנה האמיתי.
export const STADIUMS = {
  'Arsenal': ['Emirates Stadium', 60704], 'Aston Villa': ['Villa Park', 36887], 'Bournemouth': ['Dean Court', 12357], 'Brentford': ['Brentford Community Stadium', 17250],
  'Brighton & Hove Albion': ['American Express Stadium', 32176], 'Chelsea': ['Stamford Bridge', 40044], 'Coventry City': ['Coventry Building Society Arena', 32609], 'Crystal Palace': ['Selhurst Park', 25194],
  'Everton': ['Hill Dickinson Stadium', 52769], 'Fulham': ['Craven Cottage', 28107], 'Hull City': ['MKM Stadium', 24983], 'Ipswich Town': ['Portman Road', 30056],
  'Leeds United': ['Elland Road', 37633], 'Liverpool': ['Anfield', 61276], 'Manchester City': ['City of Manchester Stadium', 61038], 'Manchester United': ['Old Trafford', 74158],
  'Newcastle United': ["St James' Park", 52729], 'Nottingham Forest': ['City Ground', 31212], 'Sunderland': ['Stadium of Light', 48095], 'Tottenham Hotspur': ['Tottenham Hotspur Stadium', 62850],

  'Alavés': ['Mendizorrotza', 19840], 'Athletic Bilbao': ['San Mamés', 53289], 'Atlético Madrid': ['Riyadh Air Metropolitano', 70813], 'Barcelona': ['Spotify Camp Nou', 62652],
  'Celta Vigo': ['Balaídos', 24870], 'Deportivo La Coruña': ['Riazor', 32660], 'Elche': ['Martínez Valero', 31388], 'Espanyol': ['RCDE Stadium', 37776],
  'Getafe': ['Coliseum', 16500], 'Levante': ['Ciutat de València', 26354], 'Málaga': ['La Rosaleda', 30044], 'Osasuna': ['El Sadar', 23576],
  'Racing Santander': ['El Sardinero', 22308], 'Rayo Vallecano': ['Estadio de Vallecas', 14708], 'Real Betis': ['La Cartuja', 70000], 'Real Madrid': ['Santiago Bernabéu', 83186],
  'Real Sociedad': ['Reale Arena', 39313], 'Sevilla': ['Ramón Sánchez-Pizjuán', 43883], 'Valencia': ['Mestalla', 49430], 'Villarreal': ['Estadio de la Cerámica', 23008],

  'Atalanta': ['New Balance Arena', 23439], 'Bologna': ["Renato Dall'Ara", 38279], 'Cagliari': ['Unipol Domus', 16416], 'Como': ['Giuseppe Sinigaglia', 13602],
  'Fiorentina': ['Artemio Franchi', 43118], 'Frosinone': ['Benito Stirpe', 16227], 'Genoa': ['Luigi Ferraris', 33205], 'Inter Milan': ['San Siro', 75710],
  'Juventus': ['Allianz Stadium', 41507], 'Lazio': ['Stadio Olimpico', 70634], 'Lecce': ['Via del Mare', 30354], 'AC Milan': ['San Siro', 75710],
  'Monza': ['Brianteo', 17102], 'Napoli': ['Diego Armando Maradona', 54732], 'Parma': ['Ennio Tardini', 22352], 'Roma': ['Stadio Olimpico', 70634],
  'Sassuolo': ['Mapei Stadium', 21515], 'Torino': ['Olimpico Grande Torino', 28177], 'Udinese': ['Bluenergy Stadium', 25132], 'Venezia': ['Pier Luigi Penzo', 12048],

  'FC Augsburg': ['WWK Arena', 30660], 'Union Berlin': ['An der Alten Försterei', 22012], 'Werder Bremen': ['Weserstadion', 42100], 'Borussia Dortmund': ['Signal Iduna Park', 81365],
  'SV Elversberg': ['Waldstadion an der Kaiserlinde', 10000], 'Eintracht Frankfurt': ['Deutsche Bank Park', 59500], 'SC Freiburg': ['Europa-Park Stadion', 34700], 'Hamburger SV': ['Volksparkstadion', 57000],
  'TSG Hoffenheim': ['PreZero Arena', 30150], '1. FC Köln': ['RheinEnergieStadion', 49698], 'RB Leipzig': ['Red Bull Arena', 47800], 'Bayer Leverkusen': ['BayArena', 30210],
  'Mainz 05': ['MEWA Arena', 33305], 'Borussia Mönchengladbach': ['Borussia-Park', 54057], 'Bayern Munich': ['Allianz Arena', 75000], 'SC Paderborn': ['Home Deluxe Arena', 15000],
  'Schalke 04': ['Veltins-Arena', 62271], 'VfB Stuttgart': ['MHPArena', 60058],

  'Angers': ['Stade Raymond Kopa', 19800], 'Auxerre': ['Stade Abbé Deschamps', 17897], 'Brest': ['Stade Francis-Le Blé', 15220], 'Le Havre': ['Stade Océane', 25181],
  'Le Mans': ['Stade Marie-Marvingt', 25064], 'Lens': ['Stade Bollaert-Delelis', 38223], 'Lille': ['Stade Pierre-Mauroy', 50186], 'Lorient': ['Stade du Moustoir', 18110],
  'Lyon': ['Groupama Stadium', 59186], 'Marseille': ['Stade Vélodrome', 67394], 'Monaco': ['Stade Louis II', 16360], 'Nice': ['Allianz Riviera', 36178],
  'Paris FC': ['Stade Jean-Bouin', 20000], 'Paris Saint-Germain': ['Parc des Princes', 47926], 'Rennes': ['Roazhon Park', 29778], 'Strasbourg': ['Stade de la Meinau', 32000],
  'Toulouse': ['Stadium de Toulouse', 33150], 'Troyes': ["Stade de l'Aube", 21877],

  'Beitar Jerusalem': ['אצטדיון טדי', 31733], 'Bnei Sakhnin': ['אצטדיון דוחא', 8500], "Hapoel Be'er Sheva": ['אצטדיון טרנר', 16126], 'Hapoel Haifa': ['אצטדיון סמי עופר', 30950],
  'Hapoel Jerusalem': ['אצטדיון טדי', 31733], 'Hapoel Petah Tikva': ['אצטדיון המושבה', 11500], 'Hapoel Ramat Gan': ['אצטדיון רחובות', 6000], 'Hapoel Tel Aviv': ['אצטדיון בלומפילד', 29400],
  'Ironi Kiryat Shmona': ['אצטדיון נתניה', 13610], 'Ironi Tiberias': ['אצטדיון בראל', 5200], 'Maccabi Haifa': ['אצטדיון סמי עופר', 30950], 'Maccabi Netanya': ['אצטדיון נתניה', 13610],
  'Maccabi Petah Tikva': ['אצטדיון המושבה', 11500], 'Maccabi Tel Aviv': ['אצטדיון בלומפילד', 29400],
};
