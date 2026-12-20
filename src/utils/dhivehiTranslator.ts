/**
 * Dhivehi Translation and Phonetic Transliteration Engine for Retail & Supermarket Products
 */

// Comprehensive retail & supermarket product translation dictionary
const DICTIONARY: Record<string, string> = {
  // Commodities & Staples
  'rice': 'ހަނޑޫ',
  'basmati rice': 'ބާސްމަތީ ހަނޑޫ',
  'white rice': 'ހުދު ހަނޑޫ',
  'red rice': 'ރަތް ހަނޑޫ',
  'sugar': 'ހަކުރު',
  'white sugar': 'ހުދު ހަކުރު',
  'brown sugar': 'މުށި ހަކުރު',
  'flour': 'ފުށް',
  'wheat flour': 'ގޮދަން ފުށް',
  'baking powder': 'ބޭކިންގ ޕައުޑަރު',
  'baking soda': 'ބޭކިންގ ސޯޑާ',
  'yeast': 'ޔީސްޓް',
  'noodles': 'ނޫޑްލްސް',
  'spaghetti': 'ސްޕެގެޓީ',
  'pasta': 'ޕާސްތާ',
  'macaroni': 'މެކަރޯނީ',
  'salt': 'ލޮނު',
  'black salt': 'ކަޅު ލޮނު',
  'sea salt': 'ކަނޑު ލޮނު',
  'pepper': 'އަސޭމިރުސް',
  'black pepper': 'ކަޅު އަސޭމިރުސް',
  'white pepper': 'ހުދު އަސޭމިރުސް',
  'oil': 'ތެޔޮ',
  'cooking oil': 'ކައްކާ ތެޔޮ',
  'vegetable oil': 'ވެޖިޓަބަލް ތެޔޮ',
  'sunflower oil': 'ސަންފްލާވަރ ތެޔޮ',
  'corn oil': 'ކޯން އޮއިލް',
  'olive oil': 'ޒައިތޫނި ތެޔޮ',
  'coconut oil': 'ކާށިތެޔޮ',
  'ghee': 'ގިތެޔޮ',
  'vinegar': 'ވިނިގަރ',
  'soy sauce': 'ސޯޔާ ސޯސް',
  'chili sauce': 'މިރުސް ސޯސް',
  'tomato sauce': 'ޓޮމާޓޯ ސޯސް',
  'tomato paste': 'ޓޮމާޓޯ ޕޭސްޓް',
  'ketchup': 'ކެޗަޕް',
  'mayonnaise': 'މަޔޮނައިޒް',
  'mustard': 'މަސްޓަޑް',

  // Dairy & Refrigerated
  'milk': 'ކިރު',
  'fresh milk': 'ތާޒާ ކިރު',
  'full cream milk': 'ފުލް ކްރީމް ކިރު',
  'low fat milk': 'ލޯ ފެޓް ކިރު',
  'skimmed milk': 'ސްކިމްޑް ކިރު',
  'evaporated milk': 'އޮލަކިރު',
  'condensed milk': 'ގެރިކިރު',
  'sweetened condensed milk': 'ގެރިކިރު',
  'powdered milk': 'ކިރު ޕައުޑަރު',
  'milk powder': 'ކިރު ޕައުޑަރު',
  'butter': 'ބަޓަރު',
  'unsalted butter': 'ލޮނުނުލާ ބަޓަރު',
  'salted butter': 'ލޮނުލީ ބަޓަރު',
  'margarine': 'މާޖަރީން',
  'cheese': 'ޗީޒް',
  'cheddar cheese': 'ޗެޑަރ ޗީޒް',
  'mozzarella cheese': 'މޮޒަރެއްލާ ޗީޒް',
  'cream cheese': 'ކްރީމް ޗީޒް',
  'yogurt': 'ޔޯގަޓް',
  'yoghurt': 'ޔޯގަޓް',
  'curd': 'ކާޑް',
  'whipping cream': 'ވިޕިންގ ކްރީމް',
  'fresh cream': 'ފްރެޝް ކްރީމް',
  'cream': 'ކްރީމް',
  'ice cream': 'އައިސްކްރީމް',
  'egg': 'ބިސް',
  'eggs': 'ބިސް',
  'white eggs': 'ހުދު ބިސް',
  'brown eggs': 'މުށި ބިސް',

  // Bakery & Breakfast
  'bread': 'ޕާން',
  'white bread': 'ހުދު ޕާން',
  'brown bread': 'މުށި ޕާން',
  'bun': 'ބަނަސް',
  'buns': 'ބަނަސް',
  'cake': 'ކޭކު',
  'biscuit': 'ބިސްކޯދު',
  'biscuits': 'ބިސްކޯދު',
  'cookie': 'ކުކީސް',
  'cookies': 'ކުކީސް',
  'toast': 'ޓޯސްޓް',
  'cereal': 'ސީރިއަލް',
  'corn flakes': 'ކޯން ފްލޭކްސް',
  'oats': 'އޯޓްސް',
  'honey': 'މާމުއި',
  'jam': 'ޖޭމް',
  'peanut butter': 'ޕީނަޓް ބަޓަރު',

  // Fresh Produce - Vegetables
  'onion': 'ފިޔާ',
  'onions': 'ފިޔާ',
  'red onion': 'ރަތް ފިޔާ',
  'bombay onion': 'ބޮމްބޭ ފިޔާ',
  'potato': 'އަލުވި',
  'potatoes': 'އަލުވި',
  'sweet potato': 'ކައްޓަލަ',
  'garlic': 'ލޮނުމެދު',
  'ginger': 'އިނގުރު',
  'tomato': 'ވިލާތުބަށި',
  'tomatoes': 'ވިލާތުބަށި',
  'chili': 'މިރުސް',
  'chilies': 'މިރުސް',
  'green chili': 'ގިތެޔޮ މިރުސް',
  'githeyo mirus': 'ގިތެޔޮ މިރުސް',
  'carrot': 'ކެރެޓު',
  'carrots': 'ކެރެޓު',
  'cabbage': 'ކޮޕީފަތް',
  'lettuce': 'ސެލަޑް ފަތް',
  'cucumber': 'ކިއުކަމްބާ',
  'capsicum': 'ބޮޑު މިރުސް',
  'bell pepper': 'ބޮޑު މިރުސް',
  'eggplant': 'ބަށި',
  'brinjal': 'ބަށި',
  'pumpkin': 'ބަރަބޯ',
  'drumstick': 'މުރަނގަތޮޅި',
  'beans': 'ތޮޅި',
  'green beans': 'ތޮޅި',
  'curry leaves': 'ހިކަނދިފަތް',
  'pandan leaves': 'ރާނބާފަތް',
  'lime': 'ލުނބޯ',
  'limes': 'ލުނބޯ',
  'lemon': 'ލުނބޯ',
  'coconut': 'ކާށި',
  'young coconut': 'ކުރުނބާ',
  'grated coconut': 'ހުނި',

  // Fresh Produce - Fruits
  'apple': 'އާފަލު',
  'apples': 'އާފަލު',
  'red apple': 'ރަތް އާފަލު',
  'green apple': 'ފެހި އާފަލު',
  'orange': 'އޮރެންޖު',
  'oranges': 'އޮރެންޖު',
  'banana': 'ދޮންކެޔޮ',
  'bananas': 'ދޮންކެޔޮ',
  'mango': 'އަނބު',
  'mangoes': 'އަނބު',
  'grapes': 'މޭބިސްކަދުރު',
  'watermelon': 'ކަރާ',
  'pineapple': 'އަނަންނާސި',
  'papaya': 'ފަޅޯ',
  'strawberry': 'ސްޓްރޯބެރީ',
  'strawberries': 'ސްޓްރޯބެރީ',
  'guava': 'ފޭރު',
  'pomegranate': 'އަންނާރު',
  'dates': 'ކަދުރު',

  // Meat, Seafood & Poultry
  'chicken': 'ކުކުޅު',
  'whole chicken': 'މުޅި ކުކުޅު',
  'chicken breast': 'ކުކުޅު މޭމަސް',
  'chicken leg': 'ކުކުޅު ފައި',
  'chicken wings': 'ކުކުޅު ފިޔަގަނޑު',
  'beef': 'ގެރިމަސް',
  'mutton': 'ބަކަރިމަސް',
  'meat': 'މަސް',
  'red meat': 'ރަތްމަސް',
  'minced meat': 'މުގުރި މަސް',
  'sausage': 'ސޮސެޖް',
  'sausages': 'ސޮސެޖް',
  'chicken sausage': 'ކުކުޅު ސޮސެޖް',
  'beef sausage': 'ގެރިމަސް ސޮސެޖް',
  'nuggets': 'ނަގެޓްސް',
  'chicken nuggets': 'ކުކުޅު ނަގެޓްސް',
  'hot dog': 'ހޮޓް ޑޮގް',
  'fish': 'މަސް',
  'tuna': 'ކަންނެލި',
  'canned tuna': 'މަސްދަޅު',
  'tuna can': 'މަސްދަޅު',
  'tuna in oil': 'ތެލުގައި މަސްދަޅު',
  'tuna in brine': 'ފެނުގައި މަސްދަޅު',
  'smoked tuna': 'ވަޅޯމަސް',
  'dried fish': 'ހިކިމަސް',
  'rihaakuru': 'ރިހާކުރު',
  'prawn': 'ޑިނގާ',
  'prawns': 'ޑިނގާ',
  'shrimp': 'ޑިނގާ',

  // Beverages
  'water': 'ފެން',
  'mineral water': 'މިނަރަލް ވޯޓަރ',
  'drinking water': 'ބޯފެން',
  'tea': 'ސައިފަތް',
  'tea bag': 'ސައި ކޮތަޅު',
  'tea bags': 'ސައި ކޮތަޅު',
  'black tea': 'ކަޅު ސައިފަތް',
  'green tea': 'ގްރީން ޓީ',
  'coffee': 'ކޮފީ',
  'instant coffee': 'އިންސްޓަންޓް ކޮފީ',
  'juice': 'ޖޫސް',
  'orange juice': 'އޮރެންޖު ޖޫސް',
  'apple juice': 'އާފަލު ޖޫސް',
  'mango juice': 'އަނބު ޖޫސް',
  'soft drink': 'ސޮފްޓް ޑްރިންކް',
  'energy drink': 'އެނާޖީ ޑްރިންކް',
  'soda': 'ސޯޑާ',

  // Popular Brands & Items
  'coca cola': 'ކޮކާ ކޯލާ',
  'coke': 'ކޯކް',
  'diet coke': 'ޑައެޓް ކޯކް',
  'coca-cola': 'ކޮކާ ކޯލާ',
  'pepsi': 'ޕެޕްސީ',
  'sprite': 'ސްޕްރައިޓް',
  'fanta': 'ފެންޓާ',
  'milo': 'މައިލޯ',
  'nescafe': 'ނެސްކެފޭ',
  'lipton': 'ލިޕްޓަން',
  'red bull': 'ރެޑް ބުލް',
  'sting': 'ސްޓިންގ',
  'xl energy': 'އެކްސްއެލް',
  'tang': 'ޓޭންގް',
  'anchor': 'އެންކަރ',
  'coast': 'ކޯސްޓް',
  'nido': 'ނިޑޯ',
  'pringles': 'ޕްރިންގަލްސް',
  'oreo': 'އޮރިއޯ',
  'kitkat': 'ކިޓްކެޓް',
  'snickers': 'ސްނިކަރސް',
  'mars': 'މާރސް',
  'nutella': 'ނުޓެއްލާ',
  'marmite': 'މާމައިޓް',
  'maggi': 'މެގީ',
  'knorr': 'ނޯރ',
  'indomie': 'އިންޑޯމީ',
  'dettol': 'ޑެޓޯލް',
  'lifebuoy': 'ލައިފްބޯއި',
  'sunlight': 'ސަންލައިޓް',
  'colgate': 'ކޮލްގޭޓް',
  'closeup': 'ކްލޯސްއަޕް',

  // Household & Cleaning
  'soap': 'ސައިބޯނި',
  'bath soap': 'ގައިގަ އުނގުޅާ ސައިބޯނި',
  'hand wash': 'އަތްދޮންނަ ސައިބޯނި',
  'hand soap': 'އަތްދޮންނަ ސައިބޯނި',
  'shampoo': 'ޝޭމްޕޫ',
  'conditioner': 'ކޮންޑިޝަނަރ',
  'toothpaste': 'ދަތްއުނގުޅާ ބޭސް',
  'toothbrush': 'ދަތްއުނގުޅާ ބުރުސް',
  'detergent': 'ދޮންނަ ކުނޑި',
  'washing powder': 'ދޮންނަ ކުނޑި',
  'liquid detergent': 'ދޮންނަ ދިޔާ އެއްޗެހި',
  'dishwash liquid': 'ތަށިދޮންނަ ދިޔާ އެއްޗެހި',
  'dishwashing liquid': 'ތަށިދޮންނަ ދިޔާ އެއްޗެހި',
  'bleach': 'ބްލީޗް',
  'fabric softener': 'ފެބްރިކް ސޮފްޓްނަރ',
  'tissue': 'ޓިޝޫ',
  'facial tissue': 'މޫނުފޮހޭ ޓިޝޫ',
  'toilet paper': 'ޓޮއިލެޓް ޕޭޕަރ',
  'paper towel': 'ކިޗަން ޓަވަލް',
  'kitchen towel': 'ކިޗަން ޓަވަލް',
  'wet wipes': 'ވެޓް ވައިޕްސް',
  'wipes': 'ވައިޕްސް',
  'sponge': 'ސްޕޮންޖު',
  'trash bag': 'ކުނި ކޮތަޅު',
  'garbage bag': 'ކުނި ކޮތަޅު',
  'mosquito spray': 'މަދިރި ސްޕްރޭ',
  'mosquito coil': 'މަދިރި ކޮއިލް',
  'air freshener': 'އެއަރ ފްރެޝަނަރ',
  'floor cleaner': 'ތަޅުންގަނޑު ސާފުކުރާ',
  'glass cleaner': 'ބިއްލޫރި ސާފުކުރާ',
  'toilet cleaner': 'ފާޚާނާ ސާފުކުރާ',
  'body wash': 'ބޮޑީ ވޮޝް',
  'face wash': 'މޫނުދޮންނަ',
  'deodorant': 'ޑިއޯޑޮރަންޓް',
  'perfume': 'ސެންޓް',
  'body spray': 'ބޮޑީ ސްޕްރޭ',
  'lotion': 'ލޯޝަން',
  'sanitary pad': 'ޕޭޑް',
  'sanitary pads': 'ޕޭޑް',
  'razor': 'ބްލޭޑް',
  'cotton buds': 'ކޮޓަން ބަޑްސް',

  // Baby Care
  'diaper': 'ޑައިޕަރ',
  'diapers': 'ޑައިޕަރ',
  'baby wipes': 'ބޭބީ ވައިޕްސް',
  'baby powder': 'ބޭބީ ޕައުޑަރު',
  'baby lotion': 'ބޭބީ ލޯޝަން',
  'baby soap': 'ކުޑަކުދިންގެ ސައިބޯނި',
  'baby oil': 'ބޭބީ އޮއިލް',

  // Packaging & Unit Words
  'can': 'ދަޅު',
  'bottle': 'ފުޅި',
  'packet': 'ޕެކެޓް',
  'pack': 'ޕެކެޓް',
  'box': 'ފޮށި',
  'case': 'ކޭސް',
  'carton': 'ކޭސް',
  'tin': 'ދަޅު',
  'jar': 'ފުޅި',
  'pouch': 'ޕައުޗް',
  'sachet': 'ސާޝޭ',
  'bar': 'ބާރ',
  'roll': 'ރޯލް',
  'bag': 'ކޮތަޅު',
  'cup': 'ތަށި',
  'tub': 'ތަށި',
  'tray': 'ޓްރޭ',
  'small': 'ކުޑަ',
  'large': 'ބޮޑު',
  'big': 'ބޮޑު',
  'medium': 'މެދު',
  'mini': 'ކުޑަ',
  'family': 'ފެމިލީ',
  'regular': 'އާދައިގެ',
  'classic': 'ކްލެސިކް',
  'original': 'އޮރިޖިނަލް',
  'fresh': 'ތާޒާ',
  'hot': 'ހޫނު',
  'spicy': 'ކުޅި',
  'sweet': 'ފޮނި',
  'sour': 'ހުތް',
  'salted': 'ލޮނުލީ',
  'unsalted': 'ލޮނުނުލާ',
  'sugar free': 'ހަކުރު ނުލާ',
  'zero sugar': 'ހަކުރު ނުލާ',
  'no sugar': 'ހަކުރު ނުލާ',
  'light': 'ލައިޓް',
  'extra': 'އެކްސްޓްރާ',
  'crispy': 'ކްރިސްޕީ',
  'crunchy': 'ކްރަންޗީ',
  'frozen': 'ފްރޯޒަން',
  'instant': 'އިންސްޓަންޓް',
  'dried': 'ހިކި',
  'powder': 'ޕައުޑަރު',
  'liquid': 'ދިޔާ',
  'gel': 'ޖެލް',
  'spray': 'ސްޕްރޭ',
  'chips': 'ޗިޕްސް',
  'crisps': 'ޗިޕްސް',
  'chocolate': 'ޗޮކްލެޓް',
  'dark chocolate': 'ޑާކް ޗޮކްލެޓް',
  'milk chocolate': 'މިލްކް ޗޮކްލެޓް',
  'wafer': 'ވޭފަރ',
  'wafers': 'ވޭފަރ',
  'candy': 'މެޓާ',
  'candies': 'މެޓާ',
  'lollipop': 'ލޮލީޕޮޕް',
  'chewing gum': 'ޗުއިންގަމް',
  'gum': 'ޗުއިންގަމް',
  'nuts': 'ނަޓްސް',
  'peanuts': 'ޕީނަޓްސް',
  'almonds': 'އާމަންޑްސް',
  'cashew': 'ކެޝޫ',
  'cashews': 'ކެޝޫ',
  'popcorn': 'ޕޮޕްކޯން',
  'soup': 'ސޫޕް',
  'curry': 'ރިހަ',
  'curry powder': 'ހަވާދު',
  'turmeric': 'ރީނދޫ',
  'turmeric powder': 'ރީނދޫ',
  'chili powder': 'މިރުސް ކުނޑި',
  'coriander': 'ކޮތަނބިރި',
  'cumin': 'ދިރި',
  'cardamom': 'ކާފޫރުތޮޅި',
  'cinnamon': 'ފޮނިތޮށި',
  'cloves': 'ކަރަންފޫ',
  'vanilla': 'ވެނީލާ',
  'strawberry flavour': 'ސްޓްރޯބެރީ',
  'mango flavour': 'އަނބު',
  'orange flavour': 'އޮރެންޖު',
  'chocolate flavour': 'ޗޮކްލެޓް',
  'chicken flavour': 'ކުކުޅު',
  'beef flavour': 'ގެރިމަސް',
  'cheese flavour': 'ޗީޒް',
  'lemon flavour': 'ލުނބޯ',
  'mint': 'މިންޓް',
  'coconut milk': 'ކާށި ކިރު',
  'coconut cream': 'ކާށި ކްރީމް',
  'coconut powder': 'ކާށި ކިރު ޕައުޑަރު',
  'lentils': 'މުގު',
  'dal': 'މުގު',
  'dhal': 'މުގު',
  'chickpeas': 'ޗިކްޕީސް',
  'peanut': 'ޕީނަޓް',
  'sauce': 'ސޯސް',
  'water bottle': 'ފެންފުޅި',
  'soft drinks': 'ސޮފްޓް ޑްރިންކް',
  'battery': 'ބެޓެރީ',
  'batteries': 'ބެޓެރީ',
  'matchbox': 'އަލިފާންފޮށި',
  'matches': 'އަލިފާންފޮށި',
  'candle': 'އުއްބައްތި',
  'candles': 'އުއްބައްތި',
  'pen': 'ގަލަން',
  'pencil': 'ފަންސުރު',
  'notebook': 'ނޯޓްފޮތް',
  'book': 'ފޮތް',
  'glue': 'ތެރަސް',
  'tape': 'ޓޭޕް',
  'scissors': 'ކަތުރު'
};

// Phonetic English-to-Thaana Character Map
const PHONETIC_MAP: Record<string, string> = {
  'sh': 'ޝ',
  'th': 'ތ',
  'ch': 'ޗ',
  'kh': 'ޚ',
  'dh': 'ދ',
  'ny': 'ޏ',
  'gn': 'ޏ',
  'gh': 'ޣ',
  'ng': 'ންގ',
  'ck': 'ކ',
  'ph': 'ފ',
  'wh': 'ވ',
  'b': 'ބ',
  'c': 'ކ',
  'd': 'ޑ',
  'f': 'ފ',
  'g': 'ގ',
  'h': 'ހ',
  'j': 'ޖ',
  'k': 'ކ',
  'l': 'ލ',
  'm': 'މ',
  'n': 'ނ',
  'p': 'ޕ',
  'q': 'ޤ',
  'r': 'ރ',
  's': 'ސ',
  't': 'ޓ',
  'v': 'ވ',
  'w': 'ވ',
  'x': 'ކްސް',
  'y': 'ޔ',
  'z': 'ޒ'
};

/**
 * Phonetically transliterate an English word to valid Thaana (with proper sukun `ް` and vowel carriers `އ`).
 */
export function transliterateEnglishToThaana(word: string): string {
  if (!word) return '';
  const clean = word.toLowerCase().trim();
  const SUKUN = 'ް';
  const ALIFU = 'އ';

  // Helper: does a string end with a Thaana consonant (needs a sukun before another consonant or word end)?
  const isBareConsonant = (str: string) => {
    if (!str) return false;
    const last = str[str.length - 1];
    return /[ހ-ޱ]/.test(last) && !/[ަ-ް]/.test(last);
  };

  let result = '';
  let i = 0;

  const appendConsonant = (thaanaCons: string) => {
    if (isBareConsonant(result)) {
      result += SUKUN;
    }
    result += thaanaCons;
  };

  const appendVowel = (fili: string) => {
    // If previous char isn't a bare consonant, attach vowel sign to Alifu carrier
    if (!isBareConsonant(result)) {
      result += ALIFU;
    }
    result += fili;
  };

  while (i < clean.length) {
    const pair = i + 1 < clean.length ? clean.slice(i, i + 2) : '';
    const next = i + 1 < clean.length ? clean[i + 1] : '';

    // 2-letter vowel combos
    if (pair === 'oo') { appendVowel('ޫ'); i += 2; continue; }
    if (pair === 'ee' || pair === 'ea') { appendVowel('ީ'); i += 2; continue; }
    if (pair === 'aa') { appendVowel('ާ'); i += 2; continue; }
    if (pair === 'ai' || pair === 'ay') { appendVowel('ޭ'); i += 2; continue; }
    if (pair === 'au' || pair === 'aw') { appendVowel('ޯ'); i += 2; continue; }
    if (pair === 'ou' || pair === 'ow') {
      appendVowel('ަ');
      result += 'އު';
      i += 2;
      continue;
    }

    // Special consonant combos
    if (pair === 'qu') {
      appendConsonant('ކ');
      result += SUKUN + 'ވ';
      i += 2;
      continue;
    }
    if (pair === 'ng') {
      appendConsonant('ނ');
      result += SUKUN + 'ގ';
      i += 2;
      continue;
    }
    if (pair && PHONETIC_MAP[pair]) {
      appendConsonant(PHONETIC_MAP[pair]);
      i += 2;
      continue;
    }

    const ch = clean[i];
    // Handle soft 'c' before e, i, y
    if (ch === 'c' && (next === 'e' || next === 'i' || next === 'y')) {
      appendConsonant('ސ');
      i++;
      continue;
    }
    // Single vowels
    if (ch === 'a') { appendVowel('ަ'); i++; continue; }
    if (ch === 'e') {
      // Skip silent trailing 'e' when preceded by a consonant (e.g. "cake", "lime")
      if (i === clean.length - 1 && isBareConsonant(result) && clean.length > 2) {
        result += SUKUN;
      } else {
        appendVowel('ެ');
      }
      i++;
      continue;
    }
    if (ch === 'i') { appendVowel('ި'); i++; continue; }
    if (ch === 'o') { appendVowel('ޮ'); i++; continue; }
    if (ch === 'u') { appendVowel('ު'); i++; continue; }

    // Deduplicate identical consecutive consonants (e.g. "butter", "pepper")
    if (ch === next && PHONETIC_MAP[ch]) {
      i++;
      continue;
    }

    if (PHONETIC_MAP[ch]) {
      appendConsonant(PHONETIC_MAP[ch]);
    } else {
      if (isBareConsonant(result)) result += SUKUN;
      result += ch;
    }
    i++;
  }

  // Terminate trailing bare consonant with sukun
  if (isBareConsonant(result)) {
    result += SUKUN;
  }

  return result;
}

/**
 * Translate an English product name into natural Dhivehi
 * Example: "Coca Cola 330ml Can" -> "ކޮކާ ކޯލާ 330އެމްއެލް ދަޅު"
 * Example: "Fresh Milk 1L" -> "ތާޒާ ކިރު 1ލީޓަރު"
 */
export function translateEnglishToDhivehi(englishName: string): string {
  if (!englishName || !englishName.trim()) return '';

  const clean = englishName.trim().replace(/\s+/g, ' ');
  const lower = clean.toLowerCase();

  // 1. Direct full-phrase match
  if (DICTIONARY[lower]) {
    return DICTIONARY[lower];
  }

  // 2. Multi-word phrase matching with replacement
  let workingText = lower;
  const tokensFound: Array<{ start: number; end: number; dhivehi: string }> = [];

  // Sort dictionary keys by descending length so multi-word expressions match first
  const sortedKeys = Object.keys(DICTIONARY).sort((a, b) => b.length - a.length);

  for (const key of sortedKeys) {
    if (key.length <= 2) continue; // Skip tiny keys for broad matching
    const regex = new RegExp(`\\b${key.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'gi');
    let match;
    while ((match = regex.exec(workingText)) !== null) {
      tokensFound.push({
        start: match.index,
        end: match.index + match[0].length,
        dhivehi: DICTIONARY[key]
      });
    }
  }

  // If we matched the core phrase
  if (tokensFound.length > 0) {
    // Sort tokens by start position
    tokensFound.sort((a, b) => a.start - b.start);
    
    // Construct translated string
    let result = '';
    let lastIdx = 0;

    for (const t of tokensFound) {
      if (t.start < lastIdx) continue; // overlap
      const before = workingText.slice(lastIdx, t.start).trim();
      if (before) {
        // Transliterate remaining words (sizes, brands, codes)
        const parts = before.split(/\s+/).map(p => translateToken(p));
        result += (result ? ' ' : '') + parts.join(' ');
      }
      result += (result ? ' ' : '') + t.dhivehi;
      lastIdx = t.end;
    }

    if (lastIdx < workingText.length) {
      const remaining = workingText.slice(lastIdx).trim();
      if (remaining) {
        const parts = remaining.split(/\s+/).map(p => translateToken(p));
        result += (result ? ' ' : '') + parts.join(' ');
      }
    }

    return result.trim();
  }

  // 3. Token-by-token fallback
  const words = clean.split(/\s+/);
  const translatedWords = words.map(w => translateToken(w));
  return translatedWords.join(' ');
}

function translateToken(token: string): string {
  if (!token) return '';

  // Preserve leading/trailing punctuation (e.g. "(1L)", "apple,")
  const puncMatch = token.match(/^([^A-Za-z0-9]*)([A-Za-z0-9.\-+&']+)([^A-Za-z0-9]*)$/);
  if (!puncMatch) return token;
  const [, prefix, core, suffix] = puncMatch;
  const lower = core.toLowerCase();

  // Dictionary lookup
  if (DICTIONARY[lower]) {
    return `${prefix}${DICTIONARY[lower]}${suffix}`;
  }

  // Handle multi-pack sizes like "6x330ml" or "12x1l"
  const multiSizeMatch = lower.match(/^(\d+)x(\d+(?:\.\d+)?)(kg|gm|gr|g|ltr|l|ml|oz|pcs|pc|pkt|btl|ctn|doz|dz)?$/);
  if (multiSizeMatch) {
    const [, count, num, unit] = multiSizeMatch;
    const mappedUnit = formatUnitSuffix(unit);
    return `${prefix}${count}x${num}${mappedUnit}${suffix}`;
  }

  // Check for common size formats: e.g. "500ml", "1kg", "2l", "250gm", "1ltr"
  const sizeMatch = lower.match(/^(\d+(?:\.\d+)?)(kg|gm|gr|g|ltr|l|ml|oz|pcs|pc|pkt|btl|ctn|doz|dz)?$/);
  if (sizeMatch) {
    const num = sizeMatch[1];
    const unit = sizeMatch[2];
    if (!unit) return token;
    return `${prefix}${num}${formatUnitSuffix(unit)}${suffix}`;
  }

  // If contains pure numbers or special symbols, preserve as-is
  if (/^[\d#\-./&+]+$/.test(core)) {
    return token;
  }

  // Phonetic transliteration (with proper sukun & vowel carriers)
  return `${prefix}${transliterateEnglishToThaana(core)}${suffix}`;
}

function formatUnitSuffix(unit?: string): string {
  if (!unit) return '';
  if (unit === 'kg') return 'ކގ';
  if (unit === 'g' || unit === 'gm' || unit === 'gr') return 'ގްރާމް';
  if (unit === 'l' || unit === 'ltr') return 'ލީޓަރު';
  if (unit === 'ml') return 'އެމްއެލް';
  if (unit === 'oz') return 'އައުންސް';
  if (unit === 'pcs' || unit === 'pc') return 'އެތި';
  if (unit === 'pkt') return 'ޕެކެޓް';
  if (unit === 'btl') return 'ފުޅި';
  if (unit === 'ctn') return 'ކޭސް';
  if (unit === 'doz' || unit === 'dz') return 'ޑަޒަން';
  return unit;
}
