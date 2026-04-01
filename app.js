require('dotenv').config();
const express = require('express');
const path = require('path');

const { connectDB, User } = require('./config/db');
const Product = require('./models/product');
const Order = require('./models/order');

const app = express();
connectDB();

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.set('view engine', 'ejs');

let currentUser = null;
let cart = [];

const adminUser = { email: 'admin@cafe.com', password: '123', name: 'Deepesh Rohilla' };

const isAuthenticated = (req, res, next) => {
    if (currentUser) next();
    else res.redirect('/login');
};

const getCartCount = () => cart.reduce((sum, item) => sum + item.quantity, 0);


app.get('/', async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = 6;
    const skip = (page - 1) * limit;

    const category = req.query.category && req.query.category !== 'All'
        ? { category: req.query.category }
        : {};

    try {
        const totalProducts = await Product.countDocuments(category);
        const products = await Product.find(category).skip(skip).limit(limit);

        res.render('user/homepage', {
            products,
            user: currentUser,
            cartCount: getCartCount(),
            activeCategory: req.query.category || 'All',
            currentPage: page,
            totalPages: Math.ceil(totalProducts / limit)
        });
    } catch (err) {
        res.status(500).send("Error loading menu");
    }
});


app.get('/login', (req, res) =>
    res.render('login', { error: null, user: currentUser, cartCount: getCartCount() })
);

app.post('/login', async (req, res) => {
    const { email, password } = req.body;

    const user = await User.findOne({ email, password });

    if (user) {
        currentUser = user;
        res.redirect('/');
    } else {
        res.render('login', {
            error: 'Invalid Credentials',
            user: currentUser,
            cartCount: getCartCount()
        });
    }
});

app.get('/signup', (req, res) =>
    res.render('signup', { user: currentUser, cartCount: getCartCount() })
);

app.post('/signup', async (req, res) => {
    try {
        await new User(req.body).save();
        res.redirect('/login');
    } catch (err) {
        res.status(500).send("Error creating account");
    }
});


app.get('/admin-login', (req, res) =>
    res.render('admin/admin-login', { error: null })
);

app.post('/admin-login', (req, res) => {
    const { email, password } = req.body;

    if (email === adminUser.email && password === adminUser.password) {
        currentUser = { name: adminUser.name, isAdmin: true };
        res.redirect('/admin/dashboard');
    } else {
        res.render('admin/admin-login', { error: 'Invalid Admin Credentials' });
    }
});

app.get('/logout', (req, res) => {
    currentUser = null;
    cart = [];
    res.redirect('/');
});


app.get('/cart', (req, res) => {
    let total = cart.reduce((sum, item) =>
        sum + (item.product.price * item.quantity), 0
    );

    res.render('user/cart', {
        cart,
        total,
        user: currentUser,
        cartCount: getCartCount()
    });
});

app.post('/add-to-cart', async (req, res) => {
    const product = await Product.findById(req.body.productId);

    if (!product) return res.sendStatus(404);

    const existingItem = cart.find(
        item => item.product._id.toString() === product._id.toString()
    );

    if (existingItem) {
        existingItem.quantity += 1;
    } else {
        cart.push({ product, quantity: 1 });
    }

    res.json({ success: true, cartCount: getCartCount() });
});


app.get('/my-orders', isAuthenticated, async (req, res) => {
    const orders = await Order.find({ customer: currentUser.name })
        .sort({ createdAt: -1 });

    res.render('user/my-orders', {
        orders,
        user: currentUser,
        cartCount: getCartCount()
    });
});

app.post('/checkout', isAuthenticated, async (req, res) => {
    if (cart.length === 0) return res.redirect('/');

    const newOrder = new Order({
        orderId: 'ORD-' + Math.floor(Math.random() * 90000 + 10000),

        customer: currentUser.name,

        items: cart.map(i => ({
            name: i.product.name,
            price: i.product.price,
            quantity: i.quantity
        })),

        totalPrice: cart.reduce(
            (sum, i) => sum + (i.product.price * i.quantity), 0
        )
    });

    await newOrder.save();

    cart = [];

    res.redirect('/my-orders');
});


app.get('/admin/dashboard', async (req, res) => {
    const menu = await Product.find();

    res.render('admin/dashboard', {
        admin: adminUser,
        menu
    });
});

app.get('/admin/orders', async (req, res) => {
    const orders = await Order.find().sort({ createdAt: -1 });

    res.render('admin/orders', {
        admin: adminUser,
        orders
    });
});

app.post('/admin/add-product', async (req, res) => {
    await new Product(req.body).save();
    res.redirect('/admin/dashboard');
});

app.post('/admin/delete-product', async (req, res) => {
    await Product.findByIdAndDelete(req.body.productId);
    res.redirect('/admin/dashboard');
});

app.post('/update-order-status', async (req, res) => {
    const { orderId, status } = req.body;

    try {
        await Order.findOneAndUpdate(
            { orderId: orderId },
            { status: status }
        );

        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ success: false });
    }
});


app.listen(3000, () => {
    console.log('🚀 Server running on http://localhost:3000');
});