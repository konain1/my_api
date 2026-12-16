require('dotenv').config();
const express = require("express");
const { createClient } = require("redis");
const redis = createClient({ url: process.env.REDIS_URL });
const rateLimit = require('./middleware/redisRateLimit')



const app = express();
app.use(express.json());
app.use(rateLimit(redis));

// const redis = createClient(); // local: localhost:6379
redis.on("error", (err) => console.log("Redis error:", err));

let users = [{ id: 1, name: "Leo" }];

// नकली slow database, 2 second लगाता है
function getUserFromDB(id) {
    return new Promise((resolve) => {
        setTimeout(() => resolve(users.find((u) => u.id === id)), 2000);
    });
}

app.get("/users/:id", async (req, res) => {
    const id = Number(req.params.id);
    const key = `user:${id}`;

    const cached = await redis.get(key);
    if (cached) {
        return res.json({ source: "cache", user: JSON.parse(cached) });
    }

    const user = await getUserFromDB(id);
    if (!user) return res.status(404).json({ error: "Not found" });

    await redis.set(key, JSON.stringify(user), { EX: 60 }); // 60 sec बाद खुद मिट जाएगा
    res.json({ source: "database", user });
});

app.post("/users", async (req, res) => {
    const user = { id: users.length + 1, name: req.body.name };
    users.push(user);
    res.status(201).json(user);
});
app.put("/users/:id", async (req, res) => {
    const id = Number(req.params.id);
    const user = users.find((u) => u.id === id);
    if (!user) return res.status(404).json({ error: "Not found" });

    user.name = req.body.name;         
    await redis.del(`user:${id}`);      

    res.json({ message: "Updated", user });
});

const PORT = process.env.PORT || 3000;
redis.connect().then(() => {
    app.listen(PORT, () => console.log("Server on port 3000"));
});