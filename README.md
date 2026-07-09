# Shop Manager System - Setup Guide

## Overview
Your shop management system now runs on **localhost** with a dedicated backend server and database. All data is permanently stored in a local SQLite database instead of browser storage.

## Quick Start

### 1. Install Dependencies
```bash
cd "account management system"
npm install
```

### 2. Start the Server
```bash
npm start
```

You should see:
```
🛍️ Shop Manager running on http://localhost:3000
📱 Open the app in your browser to get started!
```

### 3. Open in Browser
- Open your web browser and go to: **http://localhost:3000**
- Your shop manager is now running!

## Features

✅ **Persistent Storage** - All data saved in local SQLite database  
✅ **Dealers Management** - Track suppliers and payments owed  
✅ **Customers Management** - Manage clients and receivables  
✅ **Billing System** - Create bills with automatic numbering  
✅ **Ledger Entries** - Complete transaction history  
✅ **Rent Tracking** - Track rented items and returns  
✅ **Bill Printing** - Print/PDF bills and ledger statements  
✅ **Bikram Sambat Support** - Display dates in Nepali calendar  

## Project Structure

```
account management system/
├── server.js                 # Node.js Express backend
├── shop_manager (1).html     # Web UI
├── package.json             # Dependencies
├── shop_data.db            # SQLite database (auto-created)
└── README.md               # This file
```

## Database Tables

- **shop_info** - Shop details (name, address, phone, PAN)
- **dealers** - Supplier information
- **dealer_txns** - Purchases and payments to dealers
- **customers** - Customer/client information
- **customer_txns** - Bills and payments from customers
- **rent_items** - Items given on rent
- **bills** - Generated bills with line items
- **bill_counter** - Bill numbering system

## API Endpoints

### Shop Info
- `GET /api/shop-info` - Get shop details
- `POST /api/shop-info` - Update shop details

### Dealers
- `GET /api/dealers` - List all dealers
- `POST /api/dealers` - Create dealer
- `DELETE /api/dealers/:id` - Delete dealer

### Dealer Transactions
- `GET /api/dealer-txns` - List all transactions
- `POST /api/dealer-txns` - Create transaction
- `DELETE /api/dealer-txns/:id` - Delete transaction

### Customers
- `GET /api/customers` - List all customers
- `POST /api/customers` - Create customer
- `DELETE /api/customers/:id` - Delete customer

### Customer Transactions
- `GET /api/customer-txns` - List all transactions
- `POST /api/customer-txns` - Create transaction
- `DELETE /api/customer-txns/:id` - Delete transaction

### Bills
- `GET /api/bills` - List all bills
- `POST /api/bills` - Create bill
- `GET /api/bills/:id` - Get specific bill
- `PUT /api/bills/:id` - Update bill
- `DELETE /api/bills/:id` - Delete bill

### Rent Items
- `GET /api/rent-items` - List all rented items
- `POST /api/rent-items` - Create rent item
- `PUT /api/rent-items/:id` - Update rent item (mark returned)
- `DELETE /api/rent-items/:id` - Delete rent item

## Stopping the Server

Press `Ctrl+C` in your terminal to stop the server.

## Backup

Your data is stored in `shop_data.db`. To backup:
```bash
# Copy the database file to a safe location
cp shop_data.db shop_data_backup_$(date +%Y%m%d).db
```

## Troubleshooting

### Port 3000 Already in Use
If port 3000 is busy, you can change it in `server.js`:
```javascript
const PORT = 3000; // Change this number
```

### Database Errors
If you get database errors, delete `shop_data.db` and restart - it will recreate automatically:
```bash
rm shop_data.db
npm start
```

### Node.js Not Installed
Download from https://nodejs.org (LTS version recommended)

## Development

To use auto-reloading during development:
```bash
npm install -D nodemon
npm run dev
```

## Requirements

- Node.js 14+
- SQLite3 (included via npm package)
- Modern web browser

Enjoy your shop management system! 🛍️
