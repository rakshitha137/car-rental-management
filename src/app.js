const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();

let connection;
async function connectDb() {
  if (mongoose.connection.readyState === 1) return;
  if (!process.env.MONGODB_URI) throw Object.assign(new Error('MONGODB_URI is not configured'), { status: 503 });
  if (!connection) connection = mongoose.connect(process.env.MONGODB_URI).catch(error => { connection = null; throw error; });
  await connection;
}

const carSchema = new mongoose.Schema({
  name: { type: String, required: true }, make: { type: String, required: true }, category: { type: String, required: true },
  pricePerDay: { type: Number, required: true }, seats: { type: Number, required: true }, transmission: { type: String, required: true },
  fuel: { type: String, required: true }, image: { type: String, required: true }, description: { type: String, required: true }, featured: { type: Boolean, default: false }
}, { timestamps: true });
const bookingSchema = new mongoose.Schema({
  car: { type: mongoose.Schema.Types.ObjectId, ref: 'Car', required: true }, customerName: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true, lowercase: true }, pickupDate: { type: Date, required: true }, returnDate: { type: Date, required: true },
  totalPrice: { type: Number, required: true, min: 0 }, status: { type: String, enum: ['confirmed', 'cancelled'], default: 'confirmed' }
}, { timestamps: true });
const Car = mongoose.models.Car || mongoose.model('Car', carSchema);
const Booking = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
function requireAdmin(req, res, next) {
  if (!process.env.ADMIN_API_KEY) return res.status(503).json({ error: 'ADMIN_API_KEY is not configured' });
  if (req.get('x-admin-key') !== process.env.ADMIN_API_KEY) return res.status(401).json({ error: 'Valid x-admin-key header required' });
  next();
}

const seedCars = [
  { name: 'Range Rover Velar', make: 'Land Rover', category: 'Luxury SUV', pricePerDay: 189, seats: 5, transmission: 'Automatic', fuel: 'Hybrid', image: 'https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?auto=format&fit=crop&w=1200&q=85', description: 'Effortless comfort and quiet confidence, wherever the road takes you.', featured: true },
  { name: 'Porsche 911 Carrera', make: 'Porsche', category: 'Sports', pricePerDay: 249, seats: 2, transmission: 'Automatic', fuel: 'Gasoline', image: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=85', description: 'A legendary drive with a pulse-quickening soundtrack and timeless design.', featured: true },
  { name: 'Mercedes-Benz C-Class', make: 'Mercedes-Benz', category: 'Premium Sedan', pricePerDay: 139, seats: 5, transmission: 'Automatic', fuel: 'Hybrid', image: 'https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?auto=format&fit=crop&w=1200&q=85', description: 'Thoughtful details and first-class comfort for every kind of escape.', featured: true },
  { name: 'BMW X5', make: 'BMW', category: 'Luxury SUV', pricePerDay: 175, seats: 5, transmission: 'Automatic', fuel: 'Gasoline', image: 'https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=1200&q=85', description: 'Room for everyone, with the unmistakable feel of the open road.', featured: true },
  { name: 'Tesla Model 3', make: 'Tesla', category: 'Electric', pricePerDay: 119, seats: 5, transmission: 'Automatic', fuel: 'Electric', image: 'https://images.unsplash.com/photo-1560958089-b8a1929cea89?auto=format&fit=crop&w=1200&q=85', description: 'Quiet, all-electric miles and intuitive tech, made for the journey.', featured: false },
  { name: 'Audi A5 Sportback', make: 'Audi', category: 'Premium Sedan', pricePerDay: 145, seats: 5, transmission: 'Automatic', fuel: 'Gasoline', image: 'https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?auto=format&fit=crop&w=1200&q=85', description: 'Sculpted lines and a composed ride for spontaneous weekends away.', featured: false }
];

router.get('/health', async (_req, res) => res.json({ status: 'ok', database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' }));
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
router.post('/cars', requireAdmin, async (req, res, next) => {
  try { await connectDb(); const car = await Car.create(req.body); res.status(201).json({ data: car }); }
  catch (error) { next(error); }
});
router.patch('/cars/:id', requireAdmin, async (req, res, next) => {
  try { await connectDb(); const car = await Car.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true }); if (!car) return res.status(404).json({ error: 'Car not found' }); res.json({ data: car }); }
  catch (error) { next(error); }
});
router.delete('/cars/:id', requireAdmin, async (req, res, next) => {
  try { await connectDb(); const car = await Car.findByIdAndDelete(req.params.id); if (!car) return res.status(404).json({ error: 'Car not found' }); res.json({ message: 'Car deleted', data: car }); }
  catch (error) { next(error); }
});

router.get('/bookings', requireAdmin, async (_req, res, next) => {
  try { await connectDb(); const bookings = await Booking.find().populate('car').sort({ createdAt: -1 }); res.json({ data: bookings, count: bookings.length }); }
  catch (error) { next(error); }
});
router.get('/bookings/:id', requireAdmin, async (req, res, next) => {
  try { await connectDb(); const booking = await Booking.findById(req.params.id).populate('car'); if (!booking) return res.status(404).json({ error: 'Booking not found' }); res.json({ data: booking }); }
  catch (error) { next(error); }
});
router.post('/bookings', async (req, res, next) => {
  try {
    await connectDb();
    const { carId, customerName, email, pickupDate, returnDate } = req.body;
    const start = new Date(pickupDate), end = new Date(returnDate);
    if (!mongoose.isValidObjectId(carId) || !customerName?.trim() || !/^\S+@\S+\.\S+$/.test(email || '') || Number.isNaN(+start) || Number.isNaN(+end) || end <= start || start < new Date(new Date().setHours(0,0,0,0))) return res.status(400).json({ error: 'Provide a valid car, name, email, and future pickup and return dates.' });
    const overlap = await Booking.exists({ car: carId, status: 'confirmed', pickupDate: { $lt: end }, returnDate: { $gt: start } });
    if (overlap) return res.status(409).json({ error: 'This car is already booked for those dates.' });
    const car = await Car.findById(carId); if (!car) return res.status(404).json({ error: 'Car not found' });
    const days = Math.ceil((end - start) / 86400000);
    const booking = await Booking.create({ car: carId, customerName, email, pickupDate: start, returnDate: end, totalPrice: days * car.pricePerDay });
    res.status(201).json({ data: await booking.populate('car') });
  } catch (error) { next(error); }
});
router.patch('/bookings/:id', requireAdmin, async (req, res, next) => {
  try { await connectDb(); const allowed = {}; if (req.body.status) allowed.status = req.body.status; const booking = await Booking.findByIdAndUpdate(req.params.id, allowed, { new: true, runValidators: true }).populate('car'); if (!booking) return res.status(404).json({ error: 'Booking not found' }); res.json({ data: booking }); }
  catch (error) { next(error); }
});
router.delete('/bookings/:id', requireAdmin, async (req, res, next) => {
  try { await connectDb(); const booking = await Booking.findByIdAndDelete(req.params.id); if (!booking) return res.status(404).json({ error: 'Booking not found' }); res.json({ message: 'Booking deleted', data: booking }); }
  catch (error) { next(error); }
});

router.use((error, _req, res, _next) => {
  if (error.name === 'ValidationError' || error.name === 'CastError') return res.status(400).json({ error: error.message });
  console.error(error);
  res.status(error.status || 500).json({ error: error.status === 503 ? error.message : 'Something went wrong. Please try again.' });
});
module.exports = router;
