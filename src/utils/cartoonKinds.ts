import { brandOf, isBrandKind } from './brands';

// ── Category → icon + tile tint ───────────────────────────────────────
// Category icon keys (and legacy names) from utils/categoryIcons map onto the
// smaller cartoon kit; the tint is the soft fill of the square behind it.
const KEY_TO_KIND: Record<string, string> = {
  cart: 'groceries', fruit: 'fruits',
  restaurant: 'food', fastfood: 'pizza', coffee: 'coffee', beer: 'coffee', icecream: 'food',
  car: 'transport', motorcycle: 'transport', bus: 'transport', train: 'transport', flight: 'travel', fuel: 'fuel', camping: 'travel',
  bag: 'shopping', jewelry: 'shopping', clothing: 'clothing', beauty: 'shopping',
  home: 'rent', sofa: 'rent', tools: 'rent', garden: 'rent',
  electricity: 'bills', water: 'bills', wifi: 'bills', washer: 'bills',
  phone: 'recharge', computer: 'recharge',
  medical: 'health', health: 'health', fitness: 'health', pharmacy: 'health',
  education: 'education', childcare: 'education', book: 'education',
  movie: 'fun', music: 'fun', gaming: 'fun', camera: 'fun', sports: 'fun', art: 'fun', pet: 'fun', smoking: 'fun',
  work: 'salary', salary: 'salary', savings: 'investment', investment: 'investment',
  gift: 'gift', charity: 'gift',
};

const NAME_TO_KIND: Record<string, string> = {
  groceries: 'groceries', grocery: 'groceries', vegetables: 'vegetables',
  food: 'food', breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snacks: 'snacks', tea: 'tea', dining: 'food',
  transport: 'transport', travel: 'travel', petrol: 'fuel', fuel: 'fuel',
  rent: 'rent', bills: 'bills', broadband: 'router', 'mobile recharge': 'recharge',
  shopping: 'shopping', 'clothing & accessories': 'clothing', clothing: 'clothing',
  health: 'health', education: 'education', books: 'books', learning: 'learning',
  entertainment: 'fun', salary: 'salary', freelance: 'freelance', 'investment return': 'investment-return',
  interest: 'interest', reward: 'reward', rewards: 'reward', social: 'social', transfer: 'transfer', reconcile: 'reconcile', gift: 'gift', settlement: 'settlement', waived: 'waived',
  'clean up': 'cleanup',
  electricity: 'electricity', water: 'water', treat: 'treat',
  fruits: 'fruits', fruit: 'fruits', other: 'other', 'bank charges': 'bank-charges', investment: 'investment', 'cred reward': 'cred-reward',
  rentomojo: 'rentomojo', emi: 'emi',
  juice: 'juice', sweet: 'sweets', sweets: 'sweets', 'gadget & accessories': 'gadget', 'personal care': 'personal-care', workspace: 'workspace', household: 'household',
  subscriptions: 'subscription', subscription: 'subscription', 'accesories repair': 'repair', 'accessories repair': 'repair', repair: 'repair',
  // Each had only the tag fallback before.
  'sent home': 'sent-home', 'passed on': 'passed-on', 'friend transfer': 'lent',
  fnf: 'fnf', 'rent advance return': 'rent-advance-return', refund: 'refund', epfo: 'epfo',
};

const KIND_TINT: Record<string, string> = {
  groceries: 'var(--c-sun-tint)', banana: 'var(--c-sun-tint)', food: 'var(--c-spend-tint)', pizza: 'var(--c-spend-tint)', coffee: 'var(--c-sun-tint)',
  transport: 'var(--c-sky-tint)', travel: 'var(--c-sky-tint)', fuel: 'var(--c-spend-tint)',
  shopping: 'var(--c-grape-tint)', clothing: 'var(--c-sky-tint)', rent: 'var(--c-spend-tint)', bills: 'var(--c-sun-tint)', recharge: 'var(--c-sky-tint)',
  health: 'var(--c-earn-tint)', education: 'var(--c-sky-tint)', fun: 'var(--c-grape-tint)',
  salary: 'var(--c-earn-tint)', investment: 'var(--c-earn-tint)', gift: 'var(--c-spend-tint)',
  card: 'var(--c-spend-tint)', bank: 'var(--c-sky-tint)', cash: 'var(--c-earn-tint)', wallet: 'var(--c-sun-tint)',
  breakfast: 'var(--c-sun-tint)', lunch: 'var(--c-sky-tint)', dinner: 'var(--c-grape-tint)', tea: 'var(--c-sun-tint)', snacks: 'var(--c-sun-tint)',
  freelance: 'var(--c-earn-tint)', interest: 'var(--c-earn-tint)', reward: 'var(--c-grape-tint)', social: 'var(--c-sky-tint)', transfer: 'var(--c-sky-tint)', reconcile: 'var(--c-grape-tint)',
  settlement: 'var(--c-sky-tint)', cleanup: 'var(--c-grape-tint)', tag: 'var(--c-sun-tint)',
  juice: 'var(--c-sun-tint)', sweet: 'var(--c-spend-tint)', gadget: 'var(--c-sky-tint)', personalcare: 'var(--c-grape-tint)',
  electricity: 'var(--c-sun-tint)', water: 'var(--c-sky-tint)', books: 'var(--c-sky-tint)', learning: 'var(--c-sky-tint)',
  treat: 'var(--c-spend-tint)', waived: 'var(--c-sky-tint)', rentomojo: 'var(--c-spend-tint)', 'investment-return': 'var(--c-earn-tint)',
  emi: 'var(--c-spend-tint)', 'bank-charges': 'var(--c-sky-tint)', 'cred-reward': 'var(--c-grape-tint)', router: 'var(--c-sky-tint)',
  workspace: 'var(--c-sky-tint)', household: 'var(--c-earn-tint)', carrot: 'var(--c-earn-tint)', subscription: 'var(--c-grape-tint)', repair: 'var(--c-sun-tint)',
  lent: 'var(--c-spend-tint)', borrowed: 'var(--c-earn-tint)', 'paid-back': 'var(--c-grape-tint)', 'got-back': 'var(--c-earn-tint)',
  'sent-home': 'var(--c-spend-tint)', 'passed-on': 'var(--c-grape-tint)', fnf: 'var(--c-earn-tint)', 'rent-advance-return': 'var(--c-sun-tint)',
  refund: 'var(--c-earn-tint)', epfo: 'var(--c-sky-tint)', 'apple-music': 'var(--c-grape-tint)', netflix: 'var(--c-spend-tint)',
  fruits: 'var(--c-spend-tint)', vegetables: 'var(--c-earn-tint)', sweets: 'var(--c-spend-tint)', 'personal-care': 'var(--c-grape-tint)',
};

const SPECIFIC_NAME_KINDS = new Set([
  'breakfast', 'lunch', 'dinner', 'tea', 'snacks', 'freelance', 'interest', 'reward', 'rewards', 'social',
  'fruits', 'fruit', 'other', 'bank charges', 'investment', 'cred reward', 'rentomojo', 'emi',
  'vegetables', 'juice', 'sweet', 'sweets', 'gadget & accessories', 'personal care', 'workspace', 'household', 'subscriptions', 'subscription',
  'accesories repair', 'accessories repair', 'repair',
  'books', 'learning', 'waived', 'treat', 'electricity', 'water', 'broadband', 'investment return',
  'sent home', 'passed on', 'friend transfer', 'fnf', 'rent advance return', 'refund', 'epfo',
]);

/** Pictures offered when creating or editing a category. Stored as `kind:<name>`. */
export const CATEGORY_KINDS = [
  'groceries', 'breakfast', 'lunch', 'dinner', 'tea', 'snacks', 'food', 'coffee', 'pizza', 'banana', 'milk',
  'transport', 'fuel', 'travel', 'shopping', 'clothing', 'bills', 'rent', 'recharge', 'health', 'education', 'fun',
  'gift', 'salary', 'freelance', 'interest', 'investment', 'reward', 'social', 'cash', 'bank', 'coins',
  'fruits', 'vegetables', 'sweets', 'personal-care', 'carrot', 'juice', 'sweet', 'gadget', 'personalcare', 'workspace', 'household', 'subscription', 'repair',
  'receipt', 'settlement', 'cleanup', 'tag',
  'electricity', 'water', 'router', 'books', 'learning', 'treat', 'waived', 'rentomojo', 'investment-return', 'emi', 'bank-charges', 'cred-reward',
  'lent', 'borrowed', 'sent-home', 'passed-on', 'fnf', 'rent-advance-return', 'refund', 'epfo',
];

export function categoryKind(iconKey: string | undefined, name: string): string {
  const n = name.trim().toLowerCase();
  if (iconKey?.startsWith('kind:')) return iconKey.slice(5);
  // A name with its own drawing (Breakfast, Tea, ...) beats a generic key like "restaurant".
  if (SPECIFIC_NAME_KINDS.has(n)) return NAME_TO_KIND[n];
  return (iconKey && KEY_TO_KIND[iconKey]) || NAME_TO_KIND[n] || 'tag';
}

export function kindTint(kind: string): string {
  // A logo brings its own colour: it sits on a plain white tile.
  if (isBrandKind(kind)) return '#fff';
  return KIND_TINT[kind] ?? 'var(--c-sun-tint)';
}

// ── Accounts ──────────────────────────────────────────────────────────
const ACCOUNT_KIND: Record<string, string> = {
  credit_card: 'card', bank_account: 'bank', cash: 'cash', upi_wallet: 'wallet', investment: 'investment', other: 'wallet',
};
/** An account's picture: its bank's or app's logo when the name says (ICICI Coral → ICICI), else by type. */
export function accountKind(type: string | undefined, name?: string): string {
  return brandOf(name, true) ?? ((type && ACCOUNT_KIND[type]) || 'wallet');
}

// ── Items (produce faces) ─────────────────────────────────────────────
const ITEM_KINDS = ['tomato', 'potato', 'onion', 'carrot', 'banana', 'milk', 'rice', 'egg'];
/** A drawn face for known produce ("Eggs" → egg), otherwise null. */
export function itemKind(name: string): string | null {
  const n = name.trim().toLowerCase();
  return brandOf(n) ?? ITEM_KINDS.find(k => n === k || n === `${k}s` || n === `${k}es` || n.startsWith(`${k} `))
    ?? ITEM_KEYWORDS.find(([word]) => n.includes(word))?.[1]
    ?? null;
}

// Things with a drawing that isn't named like the item: matched on a word in the name.
const ITEM_KEYWORDS: [string, string][] = [
  // Brands and specific things first: the first match wins, so these beat the generic words further down.
  ['apple music', 'apple-music'], ['netflix', 'netflix'],
  ['tender coconut', 'tender-coconut'], ['coconut', 'tender-coconut'], ['fanta', 'fanta'], ['munch', 'munch'], ['gems', 'gems-balls'],
  ['noodle', 'noodles'], ['kadai', 'kadai-paneer'], ['paneer', 'kadai-paneer'], ['panner', 'kadai-paneer'], ['parotta', 'parotta'], ['kaalan', 'kaalan'],
  ['idly', 'idly'], ['idli', 'idly'], ['raitha', 'raitha'], ['raita', 'raitha'],
  ['guava', 'guava'], ['gooseberry', 'gooseberry'], ['lemon', 'lemon'], ['garlic', 'garlic'], ['beet', 'beetroot'],
  ['bottle gourd', 'bottle-gourd'], ['bottle ground', 'bottle-gourd'], ['brinjal', 'brinjal'],
  ['hoodie', 'hoodie'], ['shirt', 'shirt'], ['pant', 'pant'], ['clothes', 'clothes'], ['movie', 'movie'], ['parking', 'parking'],
  ['sweet potato', 'potato'], ['banana', 'banana'], ['weighing', 'weight'],
  ['custard apple', 'custard-apple'], ['drum stick', 'drumstick'], ['drumstick', 'drumstick'], ['curry leaves', 'curry-leaves'],
  ['flour batter', 'flour-batter'], ['batter', 'flour-batter'], ['churros', 'churros'], ['mushroom', 'mushroom-bowl'],
  ['grill', 'grill-chicken'], ['poori', 'poori'], ['puri', 'poori'], ['badam milk', 'badam-milk'], ['badam', 'badam-milk'],
  ['dhoop', 'dhoop'], ['agarbatti', 'dhoop'], ['comfort', 'fabric-conditioner'], ['fabric conditioner', 'fabric-conditioner'],
  ['hdmi', 'hdmi-cable'], ['hair serum', 'hair-serum'], ['teeth whitening', 'teeth-whitening-serum'], ['mouthwash', 'mouthwash'],
  ['mouth wash', 'mouthwash'], ['hair cut', 'haircut'], ['haircut', 'haircut'], ['saree', 'saree'], ['jerkin', 'jacket'], ['jacket', 'jacket'],
  ['blanket', 'blanket'], ['tea strainer', 'tea-strainer'], ['strainer', 'tea-strainer'],
  // Reuse drawings that already exist.
  ['dosa', 'masala-dosa'], ['rasam rice', 'rice'], ['extra potato', 'potato'],
  ['masala dosa', 'masala-dosa'], ['chicken masala', 'chicken-masala'], ['kebab masala', 'kebab-masala'],
  ['sesame oil', 'sesame-oil'], ['gold winner', 'gold-winner-oil'],
  ['black pepper', 'black-pepper'], ['pepper powder', 'pepper-powder'], ['cardamom', 'cardamom'], ['cloves', 'cloves'],
  ['coriander', 'coriander-powder'], ['cumin', 'cumin-seeds'], ['fenugreek', 'fenugreek'], ['mustard', 'mustard'],
  ['chilli powder', 'red-chilli-powder'], ['red chilli', 'red-chilli-powder'], ['turmeric', 'turmeric-powder'],
  ['green peas', 'green-peas'], ['green gram', 'green-gram'], ['rajma', 'rajma'], ['toor', 'toor-dal'],
  ['chana dal', 'chana-dal'], ['kabul chana', 'kabul-chana'], ['black chickpea', 'black-chickpeas'],
  ['tooth brush', 'toothbrush'], ['toothbrush', 'toothbrush'], ['dabur', 'dabur-red-toothpaste'],
  ['cinthol', 'cinthol-soap'], ['rin soap', 'rin-soap'], ['hand wash', 'hand-wash-liquid'],
  ['harpic', 'harpic'], ['vim bar', 'vim-bar'], ['washing machine', 'washing-machine-liquid'],
  ['continental coffee', 'continental-coffee-powder'], ['sunrise coffee', 'sunrise-coffee-sachet'],
  ['toilet brush', 'toilet-brush'], ['grout', 'grout-brush'], ['knife', 'knife'], ['spoon', 'steel-spoon'],
  ['mutton biriyani', 'mutton-biriyani'], ['mutton biryani', 'mutton-biriyani'],
  ['soya chaap', 'soya-chaap-biriyani'], ['soy chaap', 'soya-chaap-biriyani'], ['dairy milk', 'dairy-milk-chocolate'],
  ['bath mesh', 'bath-mesh'], ['camphor', 'camphor'], ['cleaning cloth', 'cleaning-cloth'], ['dustpan', 'dustpan'],
  ['groundnut', 'groundnut'], ['hand towel', 'hand-towel'], ['happydent', 'happydent'], ['mesher', 'mesher'],
  ['mix seeds', 'mix-seeds'], ['moov', 'moov-ointment'], ['hanger', 'plastic-hanger'], ['plastic jar', 'plastic-jar'],
  ['sealing clip', 'sealing-clip'], ['soan papdi', 'soan-papdi'], ['table mat', 'table-mat'],
  ['coffee', 'coffee'], ['petrol', 'fuel'], ['diesel', 'fuel'], ['biriyani', 'rice'], ['biryani', 'rice'],
  ['sandwich', 'snacks'], ['samosa', 'snacks'],
  ['trimmer', 'trimmer'], ['shampoo', 'shampoo'], ['dryer', 'dryer'], ['shoe rack', 'shoerack'], ['rasagulla', 'sweet'], ['rasgulla', 'sweet'],
  ['chana', 'chickpeas'], ['chickpea', 'chickpeas'], ['bean', 'bean'], ['rava', 'rava'], ['sugar', 'sugar'],
  ['cherrinet', 'router'], ['router', 'router'],
  ['dal', 'dal'], ['gram', 'dal'], ['rajma', 'dal'], ['peas', 'dal'],
  ['masala', 'spice'], ['pepper', 'spice'], ['chilli', 'spice'], ['turmeric', 'spice'], ['cumin', 'spice'], ['clove', 'spice'],
  ['cardamom', 'spice'], ['coriander', 'spice'], ['fenugreek', 'spice'], ['mustard', 'spice'],
  [' oil', 'oil'], ['maggi', 'noodles'], ['noodle', 'noodles'], ['musel', 'cereal'], ['muesli', 'cereal'], ['cereal', 'cereal'],
  ['chocolate', 'chocolate'], ['biscuit', 'biscuit'], ['lays', 'chips'], ['chips', 'chips'], ['pudding', 'pudding'],
  ['candle', 'candle'], ['soap', 'soap'], ['hand wash', 'soap'], ['tooth', 'toothpaste'],
  ['detergent', 'detergent'], ['washing', 'detergent'], ['harpic', 'detergent'], ['vim', 'detergent'],
  ['brush', 'brush'], ['bulb', 'bulb'], ['lunch box', 'lunchbox'], ['knife', 'kitchenware'], ['spoon', 'kitchenware'],
  ['tea', 'tea'], ['bag', 'bag'],
];
