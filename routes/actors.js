const express = require('express');
const db = require('../database');
const router = express.Router();

// Get top 5 actors by film count
router.get('/top', async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT 
        a.actor_id,
        a.first_name,
        a.last_name,
        COUNT(fa.film_id) as film_count
      FROM actor a
      LEFT JOIN film_actor fa ON a.actor_id = fa.actor_id
      GROUP BY a.actor_id, a.first_name, a.last_name
      ORDER BY film_count DESC
      LIMIT 5
    `);
    res.json(rows);
  } catch (error) {
    console.error('Error fetching top actors:', error);
    res.status(500).json({ error: 'Failed to fetch top actors' });
  }
});

// Get actor by ID with details
router.get('/:id', async (req, res) => {
  try {
    const actorId = req.params.id;
    
    // Get actor details
    const [actorRows] = await db.execute(`
      SELECT 
        a.actor_id,
        a.first_name,
        a.last_name,
        a.last_update
      FROM actor a
      WHERE a.actor_id = ?
    `, [actorId]);

    if (actorRows.length === 0) {
      return res.status(404).json({ error: 'Actor not found' });
    }

    // Get actor's top 5 rented films
    const [filmRows] = await db.execute(`
      SELECT 
        f.film_id,
        f.title,
        f.description,
        f.release_year,
        f.rating,
        f.rental_rate,
        COUNT(r.rental_id) as rental_count
      FROM actor a
      JOIN film_actor fa ON a.actor_id = fa.actor_id
      JOIN film f ON fa.film_id = f.film_id
      LEFT JOIN inventory i ON f.film_id = i.film_id
      LEFT JOIN rental r ON i.inventory_id = r.inventory_id
      WHERE a.actor_id = ?
      GROUP BY f.film_id, f.title, f.description, f.release_year, f.rating, f.rental_rate
      ORDER BY rental_count DESC
      LIMIT 5
    `, [actorId]);

    const actor = actorRows[0];
    actor.top_films = filmRows;

    res.json(actor);
  } catch (error) {
    console.error('Error fetching actor details:', error);
    res.status(500).json({ error: 'Failed to fetch actor details' });
  }
});

// Search actors by name
router.get('/search/:query', async (req, res) => {
  try {
    const query = req.params.query;
    const searchTerm = `%${query}%`;

    const [rows] = await db.execute(`
      SELECT 
        a.actor_id,
        a.first_name,
        a.last_name,
        COUNT(fa.film_id) as film_count
      FROM actor a
      LEFT JOIN film_actor fa ON a.actor_id = fa.actor_id
      WHERE a.first_name LIKE ? OR a.last_name LIKE ?
      GROUP BY a.actor_id, a.first_name, a.last_name
      ORDER BY a.last_name, a.first_name
    `, [searchTerm, searchTerm]);

    res.json(rows);
  } catch (error) {
    console.error('Error searching actors:', error);
    res.status(500).json({ error: 'Failed to search actors' });
  }
});

module.exports = router;
