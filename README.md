# Sakila Movie Rental System - Backend

A RESTful API built with Express.js and MySQL for managing a movie rental system using the Sakila database.

## Features

- **Top Films API**: Get the most rented films
- **Film Management**: Search, view details, and manage films
- **Actor Management**: Get top actors and their film details
- **Rental System**: Rent films to customers with staff tracking
- **Customer & Staff Management**: Get available customers and staff for rentals

## Prerequisites

- Node.js (v14 or higher)
- MySQL Server with Sakila database
- npm or yarn

## Installation

1. Navigate to the backend directory:
```bash
cd sakila-backend
```

2. Install dependencies:
```bash
npm install
```

3. Update database configuration in `config.js`:
```javascript
module.exports = {
  database: {
    host: 'localhost',
    port: 3306,
    user: 'root',
    password: 'cs490',
    database: 'sakila'
  },
  port: 5000
};
```

4. Start the server:
```bash
# Development mode with auto-restart
npm run dev

# Production mode
npm start
```

The server will start on `http://localhost:5000`

## Environment

No separate env file is required. Configuration is in `config.js`. Ensure MySQL user has privileges for creating/selecting in `country`, `city`, `address`, `customer`.

## API Endpoints

### Films
- `GET /api/films/top-rented` - Get top 5 most rented films
- `GET /api/films/:id` - Get film details by ID
- `GET /api/films/search/:query` - Search films by name, actor, or genre
- `GET /api/films` - Get all films with pagination

### Actors
- `GET /api/actors/top` - Get top 5 actors by film count
- `GET /api/actors/:id` - Get actor details with top films
- `GET /api/actors/search/:query` - Search actors by name

### Rentals
- `POST /api/rentals/rent` - Rent a film to a customer
- `GET /api/rentals/customer/:customerId` - Get rental history for customer
- `PUT /api/rentals/return/:rentalId` - Return a rented film
- `GET /api/rentals/customers` - Get available customers
- `GET /api/rentals/staff` - Get available staff

### Customers
- `GET /api/customers` - List customers (pagination + optional search)
- `GET /api/customers/:id` - Get customer details + rental history
- `POST /api/customers` - Create customer (creates/links country, city, address). Inserts `address.location` as `POINT(0,0)`.
- `PUT /api/customers/:id` - Update customer and address
- `DELETE /api/customers/:id` - Delete customer (blocked if active rentals)

## Database Schema

The API uses the standard Sakila database schema with the following key tables:
- `film` - Movie information
- `actor` - Actor information
- `film_actor` - Many-to-many relationship between films and actors
- `rental` - Rental transactions
- `inventory` - Film inventory
- `customer` - Customer information
- `staff` - Staff information

## Error Handling

The API includes comprehensive error handling:
- Database connection errors
- Invalid input validation
- Resource not found errors
- Rental availability checks
- Proper HTTP status codes

Recent improvements:
- Fixed transaction handling by consistently using a single connection pattern (then simplified).
- Insert/update `address.location` to satisfy Sakila schema.
- More specific error messages (duplicate email, FK issues, null constraint).

## CORS

CORS is enabled for cross-origin requests from the React frontend.

## Repos

- Frontend: https://github.com/KDagz/sakila-frontend
- Backend: https://github.com/KDagz/sakila-backend
