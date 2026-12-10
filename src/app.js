const express = require('express');
const mongoose = require('mongoose');
const crypto = require('crypto');
const { promisify } = require('util');
const router = express.Router();
const scrypt = promisify(crypto.scrypt);

let connection;
let adminSeeded = false;
let adminSeedPromise;
async function connectDb() {
  if (mongoose.connection.readyState !== 1) {
    if (!process.env.MONGODB_URI) throw Object.assign(new Error('MONGODB_URI is not configured'), { status: 503 });
    if (!connection) connection = mongoose.connect(process.env.MONGODB_URI).catch(error => { connection = null; throw error; });
    await connection;
  }
  if (!adminSeeded) {
    await ensureAdminAccount();
    adminSeeded = true;
  }
}

const carSchema = new mongoose.Schema({
  name: { type: String, required: true }, make: { type: String, required: true }, category: { type: String, required: true },
  pricePerDay: { type: Number, required: true }, seats: { type: Number, required: true }, transmission: { type: String, required: true },
  fuel: { type: String, required: true }, image: { type: String, required: true }, description: { type: String, required: true }, featured: { type: Boolean, default: false }
}, { timestamps: true });
const bookingSchema = new mongoose.Schema({
  car: { type: mongoose.Schema.Types.ObjectId, ref: 'Car', required: true }, customerName: { type: String, required: true, trim: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  email: { type: String, required: true, trim: true, lowercase: true }, pickupDate: { type: Date, required: true }, returnDate: { type: Date, required: true },
  totalPrice: { type: Number, required: true, min: 0 }, status: { type: String, enum: ['confirmed', 'cancelled'], default: 'confirmed' }
}, { timestamps: true });
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' }
}, { timestamps: true });
const Car = mongoose.models.Car || mongoose.model('Car', carSchema);
const Booking = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
const User = mongoose.models.User || mongoose.model('User', userSchema);

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('base64url');
  const hash = await scrypt(password, salt, 64);
  return `${salt}.${hash.toString('base64url')}`;
}
async function verifyPassword(password, stored) {
  const [salt, encoded] = (stored || '').split('.');
  if (!salt || !encoded) return false;
  const expected = Buffer.from(encoded, 'base64url');
  const actual = await scrypt(password, salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}
async function ensureAdminAccount() {
  if (adminSeeded) return;
  if (!adminSeedPromise) adminSeedPromise = seedAdminAccount();
  try { await adminSeedPromise; }
  finally { adminSeedPromise = null; }
}
async function seedAdminAccount() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || !password) { adminSeeded = true; return; }
  const existing = await User.findOne({ email }).select('+passwordHash');
  const passwordHash = await hashPassword(password);
  if (!existing) await User.create({ name: 'Roam Admin', email, passwordHash, role: 'admin' });
  else if (existing.role !== 'admin' || !(await verifyPassword(password, existing.passwordHash))) {
    existing.role = 'admin';
    existing.passwordHash = passwordHash;
    await existing.save();
  }
  adminSeeded = true;
}
function createSession(user) {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw Object.assign(new Error('AUTH_SECRET must be at least 32 characters'), { status: 503 });
  const payload = Buffer.from(JSON.stringify({ sub: String(user._id), exp: Date.now() + 7 * 86400000 })).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}
function sessionId(req) {
  const token = (req.get('cookie') || '').split(';').map(part => part.trim()).find(part => part.startsWith('roam_session='))?.slice('roam_session='.length);
  if (!token || !process.env.AUTH_SECRET) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = crypto.createHmac('sha256', process.env.AUTH_SECRET).update(payload).digest();
  const actual = Buffer.from(signature, 'base64url');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return decoded.exp > Date.now() ? decoded.sub : null;
  } catch { return null; }
}
function setSessionCookie(res, user) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `roam_session=${createSession(user)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${secure}`);
}
async function requireAuth(req, res, next) {
  try {
    const id = sessionId(req);
    if (!id) return res.status(401).json({ error: 'Please sign in to continue.' });
    await connectDb();
    const user = await User.findById(id);
    if (!user) return res.status(401).json({ error: 'Please sign in to continue.' });
    req.user = user;
    next();
  } catch (error) { next(error); }
}
function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required.' });
  next();
}
const publicUser = user => ({ id: user.id, name: user.name, email: user.email, role: user.role });

const seedCars = [
  { name: 'Range Rover Velar', make: 'Land Rover', category: 'Luxury SUV', pricePerDay: 189, seats: 5, transmission: 'Automatic', fuel: 'Hybrid', image: 'https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?auto=format&fit=crop&w=1200&q=85', description: 'Effortless comfort and quiet confidence, wherever the road takes you.', featured: true },
  { name: 'Porsche 911 Carrera', make: 'Porsche', category: 'Sports', pricePerDay: 249, seats: 2, transmission: 'Automatic', fuel: 'Gasoline', image: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=85', description: 'A legendary drive with a pulse-quickening soundtrack and timeless design.', featured: true },
  { name: 'Mercedes-Benz C-Class', make: 'Mercedes-Benz', category: 'Premium Sedan', pricePerDay: 139, seats: 5, transmission: 'Automatic', fuel: 'Hybrid', image: 'https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?auto=format&fit=crop&w=1200&q=85', description: 'Thoughtful details and first-class comfort for every kind of escape.', featured: true },
  { name: 'BMW X5', make: 'BMW', category: 'Luxury SUV', pricePerDay: 175, seats: 5, transmission: 'Automatic', fuel: 'Gasoline', image: 'https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=1200&q=85', description: 'Room for everyone, with the unmistakable feel of the open road.', featured: true },
  { name: 'Tesla Model 3', make: 'Tesla', category: 'Electric', pricePerDay: 119, seats: 5, transmission: 'Automatic', fuel: 'Electric', image: 'https://images.unsplash.com/photo-1560958089-b8a1929cea89?auto=format&fit=crop&w=1200&q=85', description: 'Quiet, all-electric miles and intuitive tech, made for the journey.', featured: false },
  { name: 'Audi A5 Sportback', make: 'Audi', category: 'Premium Sedan', pricePerDay: 145, seats: 5, transmission: 'Automatic', fuel: 'Gasoline', image: 'https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?auto=format&fit=crop&w=1200&q=85', description: 'Sculpted lines and a composed ride for spontaneous weekends away.', featured: false }
];

router.get('/health', async (_req, res, next) => {
  try {
    await connectDb();
    res.json({ status: 'ok', database: 'connected' });
  } catch (error) { next(error); }
});
router.post('/auth/register', async (req, res, next) => {
  try {
    await connectDb();
    const { name = '', email = '', password = '' } = req.body || {};
    const normalizedEmail = String(email).trim().toLowerCase();
    if (String(name).trim().length < 2 || String(name).trim().length > 80 || !/^\S+@\S+\.\S+$/.test(normalizedEmail) || String(password).length < 8) {
      return res.status(400).json({ error: 'Enter your name, a valid email, and a password with at least 8 characters.' });
    }
    const user = await User.create({ name, email: normalizedEmail, passwordHash: await hashPassword(password) });
    setSessionCookie(res, user);
    res.status(201).json({ data: publicUser(user) });
  } catch (error) { if (error.code === 11000) return res.status(409).json({ error: 'An account with this email already exists.' }); next(error); }
});
router.post('/auth/login', async (req, res, next) => {
  try {
    await connectDb();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !(await verifyPassword(password, user.passwordHash))) return res.status(401).json({ error: 'Email or password is incorrect.' });
    setSessionCookie(res, user);
    res.json({ data: publicUser(user) });
  } catch (error) { next(error); }
});
router.post('/auth/logout', (_req, res) => {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `roam_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
  res.json({ message: 'Signed out.' });
});
router.get('/auth/me', requireAuth, (req, res) => res.json({ data: publicUser(req.user) }));
router.get('/cars', async (req, res, next) => {
  try {
    await connectDb();
    if (await Car.countDocuments() === 0) await Car.insertMany(seedCars);
    const filter = {};
    if (req.query.category && req.query.category !== 'All cars') filter.category = req.query.category;
    if (req.query.maxPrice) filter.pricePerDay = { $lte: Number(req.query.maxPrice) };
    const cars = await Car.find(filter).sort({ featured: -1, pricePerDay: 1 });
    res.json({ data: cars, count: cars.length });
  } catch (error) { next(error); }
});
router.get('/cars/:id', async (req, res, next) => {
  try { await connectDb(); const car = await Car.findById(req.params.id); if (!car) return res.status(404).json({ error: 'Car not found' }); res.json({ data: car }); }
  catch (error) { next(error); }
});
router.post('/cars', requireAuth, requireAdmin, async (req, res, next) => {
  try { await connectDb(); const car = await Car.create(req.body); res.status(201).json({ data: car }); }
  catch (error) { next(error); }
});
router.put('/cars/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    await connectDb();
    const { name, make, category, pricePerDay, seats, transmission, fuel, image, description, featured } = req.body || {};
    const car = await Car.findOneAndReplace(
      { _id: req.params.id },
      { name, make, category, pricePerDay, seats, transmission, fuel, image, description, featured: Boolean(featured) },
      { new: true, runValidators: true }
    );
    if (!car) return res.status(404).json({ error: 'Car not found' });
    res.json({ data: car });
  } catch (error) { next(error); }
});
router.patch('/cars/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try { await connectDb(); const car = await Car.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true }); if (!car) return res.status(404).json({ error: 'Car not found' }); res.json({ data: car }); }
  catch (error) { next(error); }
});
router.delete('/cars/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try { await connectDb(); const car = await Car.findByIdAndDelete(req.params.id); if (!car) return res.status(404).json({ error: 'Car not found' }); res.json({ message: 'Car deleted', data: car }); }
  catch (error) { next(error); }
});

router.get('/bookings', requireAuth, async (req, res, next) => {
  try {
    await connectDb();
    const filter = req.user.role === 'admin' ? {} : { user: req.user._id };
    const bookings = await Booking.find(filter).populate('car').sort({ createdAt: -1 });
    res.json({ data: bookings, count: bookings.length });
  }
  catch (error) { next(error); }
});
router.get('/bookings/:id', requireAuth, async (req, res, next) => {
  try {
    await connectDb();
    const booking = await Booking.findById(req.params.id).populate('car');
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    if (req.user.role !== 'admin' && String(booking.user) !== String(req.user._id)) return res.status(403).json({ error: 'You can only view your own bookings.' });
    res.json({ data: booking });
  }
  catch (error) { next(error); }
});
router.post('/bookings', requireAuth, async (req, res, next) => {
  try {
    await connectDb();
    const { carId, pickupDate, returnDate } = req.body || {};
    const { name: customerName, email } = req.user;
    const start = new Date(pickupDate), end = new Date(returnDate);
    if (!mongoose.isValidObjectId(carId) || !customerName?.trim() || !/^\S+@\S+\.\S+$/.test(email || '') || Number.isNaN(+start) || Number.isNaN(+end) || end <= start || start < new Date(new Date().setHours(0,0,0,0))) return res.status(400).json({ error: 'Provide a valid car, name, email, and future pickup and return dates.' });
    const overlap = await Booking.exists({ car: carId, status: 'confirmed', pickupDate: { $lt: end }, returnDate: { $gt: start } });
    if (overlap) return res.status(409).json({ error: 'This car is already booked for those dates.' });
    const car = await Car.findById(carId); if (!car) return res.status(404).json({ error: 'Car not found' });
    const days = Math.ceil((end - start) / 86400000);
    const booking = await Booking.create({ car: carId, user: req.user._id, customerName, email, pickupDate: start, returnDate: end, totalPrice: days * car.pricePerDay });
    res.status(201).json({ data: await booking.populate('car') });
  } catch (error) { next(error); }
});
router.patch('/bookings/:id', requireAuth, async (req, res, next) => {
  try {
    await connectDb();
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    const isAdmin = req.user.role === 'admin';
    if (!isAdmin && String(booking.user) !== String(req.user._id)) return res.status(403).json({ error: 'You can only cancel your own bookings.' });
    if (!isAdmin && req.body.status !== 'cancelled') return res.status(403).json({ error: 'Customers can only cancel their bookings.' });
    if (req.body.status) booking.status = req.body.status;
    await booking.save();
    res.json({ data: await booking.populate('car') });
  }
  catch (error) { next(error); }
});
router.delete('/bookings/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try { await connectDb(); const booking = await Booking.findByIdAndDelete(req.params.id); if (!booking) return res.status(404).json({ error: 'Booking not found' }); res.json({ message: 'Booking deleted', data: booking }); }
  catch (error) { next(error); }
});

router.use((error, _req, res, _next) => {
  if (error.name === 'ValidationError' || error.name === 'CastError') return res.status(400).json({ error: error.message });
  if (error.code === 11000) return res.status(409).json({ error: 'That record already exists.' });
  console.error(error);
  res.status(error.status || 500).json({ error: error.status === 503 ? error.message : 'Something went wrong. Please try again.' });
});
module.exports = router;
