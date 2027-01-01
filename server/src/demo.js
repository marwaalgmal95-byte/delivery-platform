// Demo data for local dev, tests and the shared Atlas cluster: five Egyptian governorates,
// 20 merchants (4 in each), 20 couriers (4 in each), 105 products and 60 orders over the last two weeks.
// All people, shops and phone numbers are invented; map points are approximate.
// Non-destructive: inserts what is missing and moves records from before the governorates into them.
import { hashPassword } from './auth.js';
import { config } from './config.js';
import { planById } from './constants.js';
import { quoteDelivery } from './dispatch.js';
import { governorateById } from './governorates.js';
import { postOrder } from './ledger.js';

export const DEMO_PASSWORD = 'Demo@1234';

const now = () => new Date().toISOString();
const addDays = (d) => new Date(Date.now() + d * 86400000).toISOString();
const minutesAgo = (m) => new Date(Date.now() - m * 60000).toISOString();
const round2 = (n) => Math.round(n * 100) / 100;
const at = (lat, lng) => ({ lat, lng });

const MERCHANTS = [
  { id: 'm1', governorate: 'CAIRO', name: 'مطعم النور', phone: '01000000001', address: 'شارع طلعت حرب، وسط البلد', location: at(30.047, 31.239), returnPolicyAccepted: true, plan: 'GROWTH' },
  { id: 'm2', governorate: 'CAIRO', name: 'جرين ماركت', phone: '01000000002', address: 'شارع عباس العقاد، مدينة نصر', location: at(30.0626, 31.337), returnPolicyAccepted: false, plan: 'STARTER' },
  { id: 'm3', governorate: 'ALEXANDRIA', name: 'أسماك البحر', phone: '01000000003', address: 'محطة الرمل', location: at(31.201, 29.901), returnPolicyAccepted: true, plan: 'BUSINESS' },
  { id: 'm4', governorate: 'PORT_SAID', name: 'صيدلية القناة', phone: '01000000004', address: 'شارع الجمهورية، حي الشرق', location: at(31.262, 32.306), returnPolicyAccepted: false, plan: 'GROWTH' },
  { id: 'm5', governorate: 'SHARQIA', name: 'حلويات الشرقية', phone: '01000000005', address: 'ميدان عرابي، الزقازيق', location: at(30.585, 31.501), returnPolicyAccepted: true, plan: 'STARTER' },
  { id: 'm6', governorate: 'LUXOR', name: 'هدايا طيبة', phone: '01000000006', address: 'شارع المحطة', location: at(25.699, 32.644), returnPolicyAccepted: true, plan: 'GROWTH' },
  { id: 'm7', governorate: 'CAIRO', name: 'مكتبة الأزهر', phone: '01000000007', address: 'شارع الأزهر، الدرب الأحمر', location: at(30.046, 31.26), returnPolicyAccepted: true, plan: 'STARTER' },
  { id: 'm8', governorate: 'CAIRO', name: 'كافيه الزمالك', phone: '01000000008', address: 'شارع البرازيل، الزمالك', location: at(30.063, 31.221), returnPolicyAccepted: true, plan: 'GROWTH' },
  { id: 'm9', governorate: 'ALEXANDRIA', name: 'بقالة سموحة', phone: '01000000009', address: 'شارع فوزي معاذ، سموحة', location: at(31.214, 29.949), returnPolicyAccepted: true, plan: 'GROWTH' },
  { id: 'm10', governorate: 'ALEXANDRIA', name: 'ملابس المنشية', phone: '01000000010', address: 'ميدان المنشية', location: at(31.199, 29.894), returnPolicyAccepted: false, plan: 'STARTER' },
  { id: 'm11', governorate: 'ALEXANDRIA', name: 'فطاطري ميامي', phone: '01000000011', address: 'شارع خالد بن الوليد، ميامي', location: at(31.267, 29.997), returnPolicyAccepted: true, plan: 'GROWTH' },
  { id: 'm12', governorate: 'PORT_SAID', name: 'أسماك بورفؤاد', phone: '01000000012', address: 'شارع الترسانة، بورفؤاد', location: at(31.25, 32.317), returnPolicyAccepted: true, plan: 'GROWTH' },
  { id: 'm13', governorate: 'PORT_SAID', name: 'موبايلات الثلاثيني', phone: '01000000013', address: 'شارع الثلاثيني', location: at(31.261, 32.297), returnPolicyAccepted: false, plan: 'BUSINESS' },
  { id: 'm14', governorate: 'PORT_SAID', name: 'مخبز العرب', phone: '01000000014', address: 'حي العرب', location: at(31.265, 32.294), returnPolicyAccepted: true, plan: 'STARTER' },
  { id: 'm15', governorate: 'SHARQIA', name: 'مكتبة الجامعة', phone: '01000000015', address: 'شارع الجامعة، الزقازيق', location: at(30.588, 31.482), returnPolicyAccepted: false, plan: 'GROWTH' },
  { id: 'm16', governorate: 'SHARQIA', name: 'مشويات بلبيس', phone: '01000000016', address: 'ميدان المحطة، بلبيس', location: at(30.42, 31.563), returnPolicyAccepted: true, plan: 'STARTER' },
  { id: 'm17', governorate: 'SHARQIA', name: 'صيدلية القومية', phone: '01000000017', address: 'حي القومية، الزقازيق', location: at(30.597, 31.491), returnPolicyAccepted: true, plan: 'BUSINESS' },
  { id: 'm18', governorate: 'LUXOR', name: 'عطارة الكرنك', phone: '01000000018', address: 'شارع الكرنك', location: at(25.714, 32.654), returnPolicyAccepted: true, plan: 'STARTER' },
  { id: 'm19', governorate: 'LUXOR', name: 'مطعم البر الغربي', phone: '01000000019', address: 'القرنة', location: at(25.728, 32.612), returnPolicyAccepted: true, plan: 'GROWTH' },
  { id: 'm20', governorate: 'LUXOR', name: 'منسوجات الأقصر', phone: '01000000020', address: 'شارع التليفزيون', location: at(25.69, 32.65), returnPolicyAccepted: false, plan: 'STARTER' },
];
// [merchant, name, price, stock (null = not counted), category]
const PRODUCTS = [
  ['m1', 'وجبة فراخ مشوية', 120, null, 'وجبات'], ['m1', 'ساندوتش شاورما', 65, null, 'ساندوتشات'], ['m1', 'بيتزا وسط', 140, null, 'بيتزا'], ['m1', 'عصير فريش', 35, 40, 'مشروبات'],
  ['m2', 'سلة خضار', 90, 25, 'خضار'], ['m2', 'كيلو تفاح', 60, 50, 'فاكهة'], ['m2', 'لبن 1 لتر', 45, 30, 'ألبان'],
  ['m3', 'سمك بلطي مشوي', 160, null, 'مشويات'], ['m3', 'جمبري مقلي', 280, 12, 'مقليات'], ['m4', 'كمامات 50 قطعة', 75, 100, 'مستلزمات'], ['m4', 'ترمومتر ديجيتال', 130, 15, 'أجهزة'],
  ['m5', 'كيلو بسبوسة', 110, 20, 'حلويات'], ['m5', 'علبة كنافة', 150, 10, 'حلويات'], ['m6', 'تمثال صغير', 200, 8, 'هدايا'], ['m6', 'بردية ملونة', 85, 35, 'هدايا'],
  ['m2', 'عيش بلدي 10 أرغفة', 20, 60, 'مخبوزات'], ['m3', 'شوربة سي فود', 95, null, 'شوربة'], ['m4', 'كحول طبي', 35, 80, 'مستلزمات'], ['m5', 'كيلو قطايف', 90, 18, 'حلويات'],
  ['m6', 'عقد فضة', 450, 6, 'هدايا'], ['m7', 'كشكول 100 ورقة', 30, 120, 'أدوات مدرسية'], ['m7', 'رواية عربية', 95, 20, 'كتب'], ['m7', 'طقم أقلام', 55, 45, 'أدوات مدرسية'],
  ['m8', 'قهوة تركي', 45, null, 'مشروبات'], ['m8', 'تشيز كيك', 85, 10, 'حلويات'], ['m8', 'كرواسون جبنة', 50, 15, 'مخبوزات'], ['m9', 'زيت 1 لتر', 85, 40, 'بقالة'],
  ['m9', 'أرز 5 كيلو', 165, 30, 'بقالة'], ['m10', 'قميص قطن', 320, 14, 'ملابس'], ['m10', 'جاكيت شتوي', 780, 5, 'ملابس'], ['m11', 'فطيرة مشلتت', 120, null, 'فطير'],
  ['m11', 'فطيرة سي فود', 190, null, 'فطير'], ['m12', 'بوري مشوي', 175, null, 'مشويات'], ['m12', 'سبيط مقلي', 240, 9, 'مقليات'], ['m13', 'سماعة بلوتوث', 390, 16, 'إكسسوارات'],
  ['m13', 'شاحن سريع', 220, 25, 'إكسسوارات'], ['m13', 'جراب موبايل', 90, 60, 'إكسسوارات'], ['m14', 'بقسماط كيلو', 70, 22, 'مخبوزات'], ['m14', 'بيتي فور كيلو', 180, 12, 'مخبوزات'],
  ['m15', 'ملازم مطبوعة', 60, 70, 'كتب'], ['m15', 'آلة حاسبة', 260, 8, 'أدوات مدرسية'], ['m16', 'كيلو كفتة', 340, null, 'مشويات'], ['m16', 'نص فرخة مشوية', 130, null, 'مشويات'],
  ['m17', 'جهاز ضغط', 850, 4, 'أجهزة'], ['m17', 'فيتامين سي', 65, 50, 'مستلزمات'], ['m18', 'كركديه نص كيلو', 75, 35, 'أعشاب'], ['m18', 'توابل مشكلة', 55, 40, 'توابل'],
  ['m19', 'طاجن خضار باللحمة', 210, null, 'وجبات'], ['m20', 'شال قطن', 190, 18, 'منسوجات'], ['m20', 'مفرش يدوي', 520, 7, 'منسوجات'],
  // More of each store (added at the end, so the ids above stay the same and the seed only inserts the new ones)
  ['m1', 'نص فرخة مشوية', 75, null, 'وجبات'], ['m1', 'كفتة مشوية بالرز', 110, null, 'وجبات'], ['m1', 'ساندوتش فول', 15, null, 'ساندوتشات'], ['m1', 'ساندوتش طعمية', 12, null, 'ساندوتشات'],
  ['m1', 'بيتزا خضار كبير', 175, null, 'بيتزا'], ['m1', 'سلطة خضرا', 25, null, 'إضافات'], ['m1', 'بطاطس محمرة', 30, null, 'إضافات'], ['m1', 'مياه معدنية', 10, 120, 'مشروبات'],
  ['m2', 'كيلو طماطم', 20, 80, 'خضار'], ['m2', 'كيلو خيار', 18, 60, 'خضار'], ['m2', 'كيلو بطاطس', 22, 90, 'خضار'], ['m2', 'كيلو موز', 40, 45, 'فاكهة'],
  ['m2', 'كيلو برتقال', 30, 70, 'فاكهة'], ['m2', 'زبادي 4 علب', 35, 40, 'ألبان'], ['m2', 'جبنة بيضا نص كيلو', 55, 25, 'ألبان'], ['m2', 'بيض 30 بيضة', 160, 20, 'ألبان'],
  ['m3', 'سمك بوري مشوي', 180, null, 'مشويات'], ['m3', 'سمك دنيس مشوي', 220, null, 'مشويات'], ['m3', 'كاليماري مقلي', 240, 15, 'مقليات'], ['m3', 'سمك فيليه مقلي', 150, null, 'مقليات'],
  ['m3', 'صينية جمبري بالرز', 260, 10, 'صواني'], ['m3', 'رز صيادية', 40, null, 'إضافات'], ['m3', 'طحينة', 15, null, 'إضافات'], ['m3', 'سلطة بابا غنوج', 20, null, 'إضافات'], ['m3', 'عصير ليمون نعناع', 30, 50, 'مشروبات'],
  ['m4', 'مسكن صداع شريط', 25, 200, 'أدوية'], ['m4', 'فيتامين سي 20 قرص', 60, 80, 'فيتامينات'], ['m4', 'جهاز ضغط ديجيتال', 650, 6, 'أجهزة'], ['m4', 'شاش طبي', 15, 150, 'إسعافات'], ['m4', 'بلاستر جروح علبة', 30, 90, 'إسعافات'],
  ['m4', 'كحول 70% نص لتر', 40, 70, 'مستلزمات'], ['m4', 'معقم إيدين', 35, 100, 'مستلزمات'], ['m4', 'كريم مرطب', 85, 40, 'عناية'], ['m4', 'واقي شمس', 220, 20, 'عناية'], ['m4', 'حفاضات أطفال', 190, 30, 'أطفال'],
  ['m5', 'كيلو جلاش بالمكسرات', 180, 12, 'حلويات'], ['m5', 'علبة بقلاوة', 200, 15, 'حلويات'], ['m5', 'أم علي', 45, null, 'حلويات'], ['m5', 'رز بلبن', 20, null, 'حلويات'], ['m5', 'كيلو غريبة', 130, 18, 'مخبوزات'],
  ['m5', 'كيلو بيتي فور', 140, 20, 'مخبوزات'], ['m5', 'كحك العيد كيلو', 160, 25, 'مخبوزات'], ['m5', 'تورتة شيكولاتة', 250, 6, 'تورت'], ['m5', 'جاتوه 6 قطع', 90, 10, 'تورت'], ['m5', 'عصير قصب', 15, null, 'مشروبات'],
  ['m6', 'سكارابيه حجر', 120, 25, 'هدايا'], ['m6', 'تمثال نفرتيتي', 350, 5, 'هدايا'], ['m6', 'شال قطن مطرز', 180, 20, 'ملابس'], ['m6', 'جلابية صعيدي', 400, 10, 'ملابس'], ['m6', 'سلسلة فضة بالخرطوش', 450, 8, 'إكسسوارات'],
  ['m6', 'ميدالية مفاتيح فرعوني', 30, 100, 'إكسسوارات'], ['m6', 'مج مرسوم', 70, 40, 'هدايا'], ['m6', 'شمعة بخور', 45, 60, 'هدايا'], ['m6', 'كتاب صور الأقصر', 150, 15, 'كتب'], ['m6', 'كارت بوستال 10 قطع', 40, 50, 'كتب'],
].map(([merchantId, name, price, stock, category], i) => ({ id: `prd-${i + 1}`, merchantId, name, price, stock, category, active: true }));
const COURIERS = [
  { id: 'c1', governorate: 'CAIRO', name: 'أحمد علي', status: 'AVAILABLE', vehicleType: 'motorcycle', location: at(30.05, 31.245) },
  { id: 'c2', governorate: 'CAIRO', name: 'عمر صالح', status: 'AVAILABLE', vehicleType: 'car', location: at(30.06, 31.33) },
  { id: 'c3', governorate: 'CAIRO', name: 'خالد حسن', status: 'OFFLINE', vehicleType: 'quarter_truck', location: at(30.03, 31.23) },
  { id: 'c4', governorate: 'ALEXANDRIA', name: 'محمود السيد', status: 'AVAILABLE', vehicleType: 'motorcycle', location: at(31.205, 29.91) },
  { id: 'c5', governorate: 'ALEXANDRIA', name: 'كريم فؤاد', status: 'BUSY', vehicleType: 'motorcycle', location: at(31.21, 29.935) },
  { id: 'c6', governorate: 'PORT_SAID', name: 'هاني جمال', status: 'AVAILABLE', vehicleType: 'bicycle', location: at(31.264, 32.3) },
  { id: 'c7', governorate: 'PORT_SAID', name: 'مصطفى رمزي', status: 'BUSY', vehicleType: 'motorcycle', location: at(31.262, 32.305) },
  { id: 'c8', governorate: 'SHARQIA', name: 'ياسر عبد الله', status: 'AVAILABLE', vehicleType: 'motorcycle', location: at(30.588, 31.498) },
  { id: 'c9', governorate: 'SHARQIA', name: 'إسلام نجيب', status: 'BUSY', vehicleType: 'car', location: at(30.5, 31.53) },
  { id: 'c10', governorate: 'LUXOR', name: 'حسن الطيب', status: 'AVAILABLE', vehicleType: 'motorcycle', location: at(25.695, 32.64) },
  { id: 'c11', governorate: 'LUXOR', name: 'علي منصور', status: 'BUSY', vehicleType: 'motorcycle', location: at(25.71, 32.65) },
  { id: 'c12', governorate: 'CAIRO', name: 'سيد رمضان', status: 'BUSY', vehicleType: 'motorcycle', location: at(30.062, 31.224) },
  { id: 'c13', governorate: 'ALEXANDRIA', name: 'وليد حمدي', status: 'AVAILABLE', vehicleType: 'car', location: at(31.262, 29.99) },
  { id: 'c14', governorate: 'ALEXANDRIA', name: 'رامي شوقي', status: 'OFFLINE', vehicleType: 'half_truck', location: at(31.19, 29.9) },
  { id: 'c15', governorate: 'PORT_SAID', name: 'أيمن البدري', status: 'AVAILABLE', vehicleType: 'motorcycle', location: at(31.252, 32.315) },
  { id: 'c16', governorate: 'PORT_SAID', name: 'شريف عوض', status: 'OFFLINE', vehicleType: 'quarter_truck', location: at(31.26, 32.29) },
  { id: 'c17', governorate: 'SHARQIA', name: 'تامر عيسى', status: 'AVAILABLE', vehicleType: 'motorcycle', location: at(30.424, 31.56) },
  { id: 'c18', governorate: 'SHARQIA', name: 'حسام الدين فتحي', status: 'OFFLINE', vehicleType: 'half_truck', location: at(30.59, 31.48) },
  { id: 'c19', governorate: 'LUXOR', name: 'عبد الرحيم سعد', status: 'AVAILABLE', vehicleType: 'car', location: at(25.727, 32.615) },
  { id: 'c20', governorate: 'LUXOR', name: 'ناصر أبو الحجاج', status: 'OFFLINE', vehicleType: 'bicycle', location: at(25.69, 32.645) },
].map((c, i) => ({ ...c, phone: `011000000${String(i + 1).padStart(2, '0')}` }));
const USERS = [
  { id: 'u-admin', email: 'admin@demo.local', name: 'غرفة العمليات', role: 'admin' },
  ...MERCHANTS.map((m, i) => ({ id: `u-${m.id}`, email: `merchant${i + 1}@demo.local`, name: m.name, role: 'merchant', merchantId: m.id })),
  ...COURIERS.map((c, i) => ({ id: `u-${c.id}`, email: `courier${i + 1}@demo.local`, name: c.name, role: 'courier', courierId: c.id })),
];
// [id, merchant, status, courier, customer, address, point, amount, notes, finished this many days ago]
const ORDERS = [
  ['ord-1001', 'm1', 'CREATED', null, 'سارة محمد', 'شارع 26 يوليو، الزمالك', at(30.0609, 31.2197), 185, ''],
  ['ord-1002', 'm2', 'CREATED', null, 'فهد ناصر', 'شارع الميرغني، مصر الجديدة', at(30.0911, 31.3225), 140, 'اتصل قبل ما توصل'],
  ['ord-1003', 'm2', 'DELIVERED', 'c3', 'منى عادل', 'شارع مكرم عبيد، مدينة نصر', at(30.066, 31.345), 320, ''],
  ['ord-1004', 'm1', 'CANCELLED', null, 'يوسف علي', 'شارع 9، المعادي', at(29.9602, 31.2569), 95, ''],
  ['ord-1005', 'm3', 'CREATED', null, 'هبة فؤاد', 'سموحة', at(31.2156, 29.9553), 260, ''],
  ['ord-1006', 'm3', 'IN_DELIVERY', 'c5', 'كريم سامي', 'سيدي جابر', at(31.219, 29.942), 410, 'الدور الرابع'],
  ['ord-1007', 'm3', 'DELIVERED', 'c4', 'نورهان أشرف', 'ميامي', at(31.269, 29.995), 350, ''],
  ['ord-1008', 'm4', 'CREATED', null, 'عمرو حسن', 'حي العرب', at(31.265, 32.295), 75, ''],
  ['ord-1009', 'm4', 'ASSIGNED', 'c7', 'دينا شريف', 'بورفؤاد', at(31.248, 32.319), 120, ''],
  ['ord-1010', 'm4', 'DELIVERED', 'c6', 'طارق لطفي', 'حي الزهور', at(31.256, 32.28), 90, ''],
  ['ord-1011', 'm5', 'CREATED', null, 'إيمان صبري', 'حي القومية، الزقازيق', at(30.596, 31.49), 210, ''],
  ['ord-1012', 'm5', 'DELAYED', 'c9', 'سامح عطية', 'بلبيس', at(30.42, 31.562), 165, ''],
  ['ord-1013', 'm5', 'RETURNED', 'c8', 'ليلى فتحي', 'منيا القمح', at(30.519, 31.346), 130, ''],
  ['ord-1014', 'm6', 'CREATED', null, 'مريم بطرس', 'الكرنك', at(25.718, 32.656), 275, ''],
  ['ord-1015', 'm6', 'IN_DELIVERY', 'c11', 'محمد القناوي', 'القرنة، البر الغربي', at(25.73, 32.61), 190, ''],
  ['ord-1016', 'm6', 'DELIVERED', 'c10', 'جورج حليم', 'كورنيش النيل', at(25.695, 32.637), 230, ''],
  ['ord-1017', 'm5', 'DELIVERED', 'c8', 'رضا الشافعي', 'حي الزهور، الزقازيق', at(30.578, 31.51), 240, ''],
  ['ord-1018', 'm7', 'DELIVERED', 'c3', 'أمل جابر', 'شارع قصر النيل', at(30.045, 31.236), 95, '', 0],
  ['ord-1019', 'm9', 'DELIVERED', 'c13', 'باسم رشدي', 'كامب شيزار', at(31.208, 29.922), 150, '', 1],
  ['ord-1020', 'm12', 'CREATED', null, 'تقى حسين', 'حي الشرق', at(31.264, 32.307), 220, '', 2],
  ['ord-1021', 'm15', 'DELIVERED', 'c17', 'جمال فريد', 'شارع المحافظة، الزقازيق', at(30.583, 31.506), 340, '', 3],
  ['ord-1022', 'm18', 'DELIVERED', 'c19', 'حنان زكي', 'شارع التليفزيون', at(25.692, 32.649), 180, '', 4],
  ['ord-1023', 'm8', 'RETURNED', 'c3', 'خديجة عمر', 'الدقي، شارع التحرير', at(30.038, 31.212), 410, '', 5],
  ['ord-1024', 'm10', 'DELIVERED', 'c13', 'داليا نبيل', 'سيدي بشر', at(31.257, 29.984), 130, '', 6],
  ['ord-1025', 'm13', 'DELIVERED', 'c15', 'رحاب ماهر', 'حي الضواحي', at(31.25, 32.285), 275, '', 7],
  ['ord-1026', 'm16', 'CANCELLED', null, 'زياد توفيق', 'أبو حماد', at(30.531, 31.677), 85, '', 8],
  ['ord-1027', 'm19', 'DELIVERED', 'c19', 'سلوى إمام', 'شارع خالد بن الوليد', at(25.688, 32.635), 190, '', 9],
  ['ord-1028', 'm11', 'CREATED', null, 'شادي كمال', 'محرم بك', at(31.189, 29.912), 260, '', 10],
  ['ord-1029', 'm14', 'DELIVERED', 'c16', 'صفاء رفعت', 'بورفؤاد، شارع الجمهورية', at(31.246, 32.321), 95, '', 11],
  ['ord-1030', 'm17', 'DELIVERED', 'c18', 'ضياء حمزة', 'شارع فاروق، الزقازيق', at(30.586, 31.503), 150, '', 12],
  ['ord-1031', 'm20', 'DELIVERED', 'c20', 'عادل قاسم', 'الطود', at(25.585, 32.533), 220, '', 13],
  ['ord-1032', 'm2', 'CREATED', null, 'غادة صلاح', 'العباسية', at(30.066, 31.277), 340, '', 0],
  ['ord-1033', 'm3', 'DELIVERED', 'c14', 'فادي منير', 'جليم', at(31.241, 29.965), 180, '', 1],
  ['ord-1034', 'm4', 'DELIVERED', 'c16', 'كوثر عبد الله', 'حي المناخ', at(31.262, 32.287), 410, '', 2],
  ['ord-1035', 'm5', 'RETURNED', 'c18', 'لمياء سليم', 'بلبيس، شارع بورسعيد', at(30.417, 31.566), 130, '', 3],
  ['ord-1036', 'm6', 'DELIVERED', 'c20', 'ماجد وهبة', 'الكرنك الجديد', at(25.722, 32.66), 275, '', 4],
  ['ord-1037', 'm7', 'DELIVERED', 'c12', 'نادر شعبان', 'حدائق القبة', at(30.086, 31.285), 85, '', 5],
  ['ord-1038', 'm9', 'CANCELLED', null, 'هشام عاطف', 'كامب شيزار', at(31.208, 29.922), 190, '', 6],
  ['ord-1039', 'm12', 'DELIVERED', 'c15', 'وفاء بدر', 'حي الشرق', at(31.264, 32.307), 260, '', 7],
  ['ord-1040', 'm15', 'CREATED', null, 'ياسمين طه', 'شارع المحافظة، الزقازيق', at(30.583, 31.506), 95, '', 8],
  ['ord-1041', 'm18', 'DELIVERED', 'c19', 'أسامة غانم', 'شارع التليفزيون', at(25.692, 32.649), 150, '', 9],
  ['ord-1042', 'm8', 'DELIVERED', 'c3', 'بسمة لبيب', 'شارع قصر النيل', at(30.045, 31.236), 220, '', 10],
  ['ord-1043', 'm10', 'DELIVERED', 'c13', 'ثريا مختار', 'سيدي بشر', at(31.257, 29.984), 340, '', 11],
  ['ord-1044', 'm13', 'CREATED', null, 'جيهان وجدي', 'حي الضواحي', at(31.25, 32.285), 180, '', 12],
  ['ord-1045', 'm16', 'DELIVERED', 'c17', 'حازم نصار', 'أبو حماد', at(30.531, 31.677), 410, '', 13],
  ['ord-1046', 'm19', 'DELIVERED', 'c19', 'رنا الجندي', 'شارع خالد بن الوليد', at(25.688, 32.635), 130, '', 0],
  ['ord-1047', 'm11', 'RETURNED', 'c14', 'سهى عزام', 'محرم بك', at(31.189, 29.912), 275, '', 1],
  ['ord-1048', 'm14', 'DELIVERED', 'c16', 'شيماء ربيع', 'بورفؤاد، شارع الجمهورية', at(31.246, 32.321), 85, '', 2],
  ['ord-1049', 'm17', 'DELIVERED', 'c18', 'طه محروس', 'شارع فاروق، الزقازيق', at(30.586, 31.503), 190, '', 3],
  ['ord-1050', 'm20', 'CANCELLED', null, 'عبير نور', 'الطود', at(25.585, 32.533), 260, '', 4],
  ['ord-1051', 'm2', 'DELIVERED', 'c3', 'فريدة مجدي', 'الدقي، شارع التحرير', at(30.038, 31.212), 95, '', 5],
  ['ord-1052', 'm3', 'CREATED', null, 'قاسم هلال', 'جليم', at(31.241, 29.965), 150, '', 6],
  ['ord-1053', 'm4', 'DELIVERED', 'c16', 'لبنى فهمي', 'حي المناخ', at(31.262, 32.287), 220, '', 7],
  ['ord-1054', 'm5', 'DELIVERED', 'c18', 'مدحت سيف', 'بلبيس، شارع بورسعيد', at(30.417, 31.566), 340, '', 8],
  ['ord-1055', 'm6', 'DELIVERED', 'c20', 'نهى حلمي', 'الكرنك الجديد', at(25.722, 32.66), 180, '', 9],
  ['ord-1056', 'm7', 'CREATED', null, 'هالة ثابت', 'العباسية', at(30.066, 31.277), 410, '', 10],
  ['ord-1057', 'm9', 'DELIVERED', 'c13', 'وائل شاكر', 'كامب شيزار', at(31.208, 29.922), 130, '', 11],
  ['ord-1058', 'm12', 'DELIVERED', 'c15', 'يارا مراد', 'حي الشرق', at(31.264, 32.307), 275, '', 12],
  ['ord-1059', 'm15', 'RETURNED', 'c17', 'إبراهيم الدسوقي', 'شارع المحافظة، الزقازيق', at(30.583, 31.506), 85, '', 13],
  ['ord-1060', 'm8', 'IN_DELIVERY', 'c12', 'نجلاء عيد', 'الدقي، شارع التحرير', at(30.038, 31.212), 190, '', 0],
];
const PATHS = {
  CREATED: ['CREATED'], CANCELLED: ['CREATED', 'CANCELLED'], ASSIGNED: ['CREATED', 'ASSIGNED'], IN_DELIVERY: ['CREATED', 'ASSIGNED', 'IN_DELIVERY'],
  DELAYED: ['CREATED', 'ASSIGNED', 'IN_DELIVERY', 'DELAYED'], DELIVERED: ['CREATED', 'ASSIGNED', 'IN_DELIVERY', 'DELIVERED'], RETURNED: ['CREATED', 'ASSIGNED', 'IN_DELIVERY', 'RETURNED'],
};
const NOTES = { CREATED: 'الطلب اتعمل', RETURNED: 'العميل مابيردش على الرقمين', CANCELLED: 'العميل غيّر رأيه', DELAYED: 'زحمة على الطريق' };

function buildOrder([id, merchantId, status, courierId, customerName, address, location, amount, notes, daysAgo = 0], i) {
  const m = MERCHANTS.find((x) => x.id === merchantId);
  const n = String(i + 1).padStart(2, '0');
  const path = PATHS[status];
  const start = ['DELIVERED', 'RETURNED', 'CANCELLED'].includes(status) ? 180 + (i % 17) * 20 + daysAgo * 1440 : 15 * path.length;
  const history = path.map((s, k) => ({ status: s, at: minutesAgo(start - k * 12), by: 'seed', note: NOTES[s] || '' }));
  const { deliveryFee } = quoteDelivery(m, location);
  const pct = planById(m.plan).commissionPct;
  return {
    id, merchantId, governorate: m.governorate, customerName, customerPhone: `012000000${n}`, customerPhoneAlt: `015000000${n}`, address, location, amount, notes, deliveryFee,
    status, courierId, rated: false, returnReason: status === 'RETURNED' ? NOTES.RETURNED : null, returnFault: null, version: 0, trackingToken: id,
    fees: status !== 'DELIVERED' ? null : {
      currency: config.currency, deliveryFee, merchantCommission: round2((amount * pct) / 100), commissionPct: pct, courierPlatformFee: config.platformFee, courierFeeWaived: false,
    },
    dispatch: { attempts: 0, rejectedBy: [], escalatedAt: null, respondBy: null },
    history, createdAt: history[0].at, updatedAt: history.at(-1).at,
  };
}

// One read per collection, so a restart against Atlas stays quick.
const existingRows = async (store, name) => new Map((await store.list(name)).map((r) => [r.id, r]));

export async function seedDemo(store) {
  const t = now();
  const [merchants, couriers, products, users, orders] = await Promise.all(['merchants', 'couriers', 'products', 'users', 'orders'].map((n) => existingRows(store, n)));
  for (const { plan, ...m } of MERCHANTS) {
    const trial = plan === 'STARTER';
    const subscription = { planId: plan, status: trial ? 'TRIAL' : 'ACTIVE', startedAt: t, renewsAt: addDays(trial ? config.trialDays : 30), dedicatedCouriers: 0 };
    const existing = merchants.get(m.id);
    if (!existing) await store.insert('merchants', { ...m, subscription, createdAt: t, updatedAt: t });
    else if (!existing.governorate) await store.update('merchants', m.id, { ...m, subscription: existing.subscription || subscription, updatedAt: t });
  }
  for (const c of COURIERS) {
    const { status, ...profile } = c;
    const defaults = { feeCredits: c.id === 'c8' ? config.returnCompensationCredits : 0, ratingAvg: null, ratingCount: 0, earningsFeesPaid: 0 };
    const existing = couriers.get(c.id);
    if (!existing) await store.insert('couriers', { ...c, ...defaults, createdAt: t, updatedAt: t });
    else if (!existing.governorate) await store.update('couriers', c.id, { ...(existing.feeCredits === undefined ? defaults : {}), ...profile, updatedAt: t });
  }
  for (const p of PRODUCTS) if (!products.has(p.id)) await store.insert('products', { ...p, createdAt: t, updatedAt: t });
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  for (const u of USERS) {
    const existing = users.get(u.id);
    if (!existing) await store.insert('users', { ...u, passwordHash, createdAt: t });
    else if (existing.name !== u.name) await store.update('users', u.id, { name: u.name });
  }
  for (const o of ORDERS.map(buildOrder)) {
    const existing = orders.get(o.id);
    if (!existing) {
      await store.insert('orders', o);
      await postOrder(store, o);
    } else if (!existing.governorate) {
      const { governorate, customerName, customerPhone, customerPhoneAlt, address, location, amount, notes, deliveryFee } = o;
      await store.update('orders', o.id, { governorate, customerName, customerPhone, customerPhoneAlt, address, location, amount, notes, deliveryFee });
    }
  }
  await seedRatings(store);
  await seedQueues(store, passwordHash);
  await moveOldRecords(store);
}

// Customer ratings for couriers who have none yet. One rating per delivered order, like the real flow.
const STARS = [[5, 'سريع ومحترم'], [4, 'كويس، اتأخر شوية'], [5, ''], [5, 'التزام بالميعاد'], [3, 'محتاج يتصل قبل ما يوصل']];
async function seedRatings(store) {
  const couriers = await existingRows(store, 'couriers');
  const done = await existingRows(store, 'ratings');
  const totals = {};
  const rated = ORDERS.filter(([id, , status, c]) => status === 'DELIVERED' && Number(c.slice(1)) >= 12 && !couriers.get(c)?.ratingCount && !done.has(`rat-${id}`));
  for (const [i, [orderId, , , courierId]] of rated.entries()) {
    const [stars, comment] = STARS[i % STARS.length];
    await store.insert('ratings', { id: `rat-${orderId}`, orderId, courierId, stars, comment, createdAt: now(), updatedAt: now() });
    await store.update('orders', orderId, { rated: true });
    (totals[courierId] ||= []).push(stars);
  }
  for (const [id, list] of Object.entries(totals)) await store.update('couriers', id, { ratingAvg: round2(list.reduce((a, b) => a + b, 0) / list.length), ratingCount: list.length });
}

// Something to decide on in every operations queue.
async function seedQueues(store, passwordHash) {
  const base = { createdAt: minutesAgo(300), updatedAt: minutesAgo(300) };
  const rows = {
    courier_applications: [
      { id: 'app-1', name: 'سيد عبد الحميد', email: 'apply1@demo.local', phone: '01100000091', governorate: 'SHARQIA', city: 'الزقازيق', vehicleType: 'motorcycle', experienceYears: 2 },
      { id: 'app-2', name: 'بيتر ناجي', email: 'apply2@demo.local', phone: '01100000092', governorate: 'LUXOR', city: 'الأقصر', vehicleType: 'car', experienceYears: 4 },
      { id: 'app-3', name: 'مينا عادل', email: 'apply3@demo.local', phone: '01100000093', governorate: 'CAIRO', city: 'شبرا', vehicleType: 'motorcycle', experienceYears: 1 },
      { id: 'app-4', name: 'عبده السويسي', email: 'apply4@demo.local', phone: '01100000094', governorate: 'PORT_SAID', city: 'حي العرب', vehicleType: 'bicycle', experienceYears: 0 },
      { id: 'app-5', name: 'أشرف مبروك', email: 'apply5@demo.local', phone: '01100000095', governorate: 'ALEXANDRIA', city: 'العجمي', vehicleType: 'half_truck', experienceYears: 6 },
    ].map((a) => ({ ...a, passwordHash, status: 'PENDING', reviewNote: '' })),
    complaints: [
      { id: 'cmp-1', category: 'DELAY', message: 'الطلب متأخر عن ميعاده', orderId: 'ord-1012', againstRole: 'courier', contactName: 'سامح عطية', contactPhone: '01200000012', fromRole: 'customer' },
      { id: 'cmp-2', category: 'WRONG_ITEM', message: 'وصلني صنف غير اللي طلبته', orderId: 'ord-1007', againstRole: 'merchant', contactName: 'نورهان أشرف', contactPhone: '01200000007', fromRole: 'customer' },
    ].map((c) => ({ ...c, fromUserId: null, status: 'OPEN', resolution: '' })),
    vehicle_requests: [
      { id: 'veh-1', governorate: 'CAIRO', vehicleType: 'quarter_truck', pickupAddress: 'مدينة نصر، القاهرة', dropoffAddress: 'الزقازيق، الشرقية', distanceKm: 80, scheduledAt: addDays(2), cargoDescription: 'عفش شقة صغيرة', contactName: 'رامي عزت', contactPhone: '01200000093', merchantId: null, courierId: null, status: 'OPEN', currency: config.currency },
      { id: 'veh-2', governorate: 'ALEXANDRIA', vehicleType: 'half_truck', pickupAddress: 'العجمي، الإسكندرية', dropoffAddress: 'سموحة، الإسكندرية', distanceKm: 22, scheduledAt: addDays(1), cargoDescription: 'أجهزة منزلية', contactName: 'نبيلة شاهين', contactPhone: '01200000094', merchantId: null, courierId: null, status: 'OPEN', currency: config.currency },
      { id: 'veh-3', governorate: 'LUXOR', vehicleType: 'car', pickupAddress: 'شارع المحطة، الأقصر', dropoffAddress: 'إسنا، الأقصر', distanceKm: 55, scheduledAt: addDays(3), cargoDescription: 'كراتين هدايا', contactName: 'عزت بولس', contactPhone: '01200000095', merchantId: null, courierId: null, status: 'OPEN', currency: config.currency },
    ],
  };
  for (const [name, list] of Object.entries(rows)) for (const r of list) if (!(await store.get(name, r.id))) await store.insert(name, { ...r, ...base });
}

// Records created before the governorates (old Riyadh test data): Cairo, or the merchant's governorate.
async function moveOldRecords(store) {
  for (const name of ['merchants', 'couriers']) {
    for (const r of await store.list(name)) if (!r.governorate) await store.update(name, r.id, { governorate: 'CAIRO', location: null });
  }
  for (const o of await store.list('orders')) {
    if (o.governorate) continue;
    const governorate = (await store.get('merchants', o.merchantId))?.governorate || 'CAIRO';
    await store.update('orders', o.id, { governorate, address: governorateById(governorate).name, location: null });
  }
}
