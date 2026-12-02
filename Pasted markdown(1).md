Yes. With the architecture we just designed, **WebSocket should sit inside your Delivery/Tracking part of the system** and its job is very specific:

> The Mediater App sends its current GPS position to the backend, and the backend broadcasts the latest authorized position to the User App in real time.

The user should **not** send GPS. The mediator does.

---

# 1. First understand the complete WebSocket flow

For your example:

```text
User 1
TRK10001
Visakhapatnam → Chennai
```

At some point:

```text
Order 10001
      ↓
Inventory 5003
      ↓
Delivery 7003
      ↓
Mediator M200
```

Now the mediator's phone is moving.

The architecture is:

```text
                    MEDIATER APP
                         │
                         │ GPS
                         ▼
                 WebSocket Connection
                         │
                         ▼
                DELIVERY SERVICE
                         │
              ┌──────────┴──────────┐
              │                     │
              ▼                     ▼
           MongoDB             WebSocket Server
              │                     │
              │                     │
              │             authorized users
              │                     │
              │                     ▼
              │                 USER APP
              │                     │
              │                     ▼
              │                  LIVE MAP
```

The important point:

**The mediator's WebSocket connection and the user's WebSocket connection are two separate connections.**

---

# 2. You actually need two types of WebSocket clients

### Mediater

```text
MEDIATER APP
     │
     │ emits location
     ▼
WebSocket Server
```

### User

```text
USER APP
     │
     │ subscribes to tracking
     ▼
WebSocket Server
     │
     │ receives location
     ▼
LIVE MAP
```

The backend is the middleman.

---

# 3. What should the mediator send?

Do **not** send only:

```json
{
  "latitude": 16.5,
  "longitude": 80.6
}
```

The backend needs to know which delivery the location belongs to.

Send something like:

```json
{
  "delivery_id": 7003,
  "coordinates": {
    "latitude": 16.5062,
    "longitude": 80.6480
  },
  "speed": 48.5,
  "heading": 132.4,
  "accuracy": 5.2,
  "timestamp": "2026-08-23T10:30:20Z"
}
```

But there's an important security improvement:

### Don't trust `mediater_id` sent by the app.

The mediator authenticates using JWT.

So:

```text
JWT
 ↓
Backend knows:
mediater_id = M200
```

Then the server itself associates:

```text
delivery_id = 7003
mediater_id = M200
```

The client doesn't get to claim:

```text
"I'm mediator M999"
```

---

# 4. How does the backend know which delivery?

When the mediator starts a delivery:

```text
delivery_id = 7003
mediater_id = M200
inventory_id = 5003
```

The mediator app receives:

```json
{
  "delivery_id": 7003
}
```

Then its WebSocket connection can be associated with:

```text
M200 → Delivery 7003
```

---

# 5. Socket.IO is a good choice for your project

Since your backend is Node.js/Express, I recommend:

```text
Socket.IO
```

rather than implementing raw WebSocket protocol yourself.

You get:

- automatic reconnection
- rooms
- events
- connection handling
- authentication middleware
- broadcasting
- acknowledgements

Your architecture becomes:

```text
Node.js
   │
   ├── Express
   │
   └── Socket.IO
```

---

# 6. Your backend structure

Inside your Delivery Service:

```text
delivery-service/
│
├── src/
│   │
│   ├── server.ts
│   ├── app.ts
│   │
│   ├── controllers/
│   │   └── delivery.controller.ts
│   │
│   ├── services/
│   │   ├── delivery.service.ts
│   │   └── tracking.service.ts
│   │
│   ├── websocket/
│   │   ├── socket.ts
│   │   ├── mediator.socket.ts
│   │   └── user.socket.ts
│   │
│   ├── routes/
│   │   └── delivery.routes.ts
│   │
│   ├── middleware/
│   │   └── socket-auth.ts
│   │
│   └── database/
│       └── mongodb.ts
│
└── package.json
```

---

# 7. Backend WebSocket server

Your Node.js server will have something conceptually like:

```text
HTTP Server
     │
     ├── REST API
     │
     └── Socket.IO
```

For example:

```text
http://api.yourapp.com
```

and:

```text
ws://api.yourapp.com/socket.io
```

With HTTPS:

```text
wss://api.yourapp.com/socket.io
```

In production, you should use:

```text
WSS
```

not plain:

```text
WS
```

---

# 8. Mediater connection

When mediator opens the app:

```text
Mediator App
     ↓
Login
     ↓
OTP
     ↓
JWT
     ↓
Connect WebSocket
```

The connection includes the JWT.

Backend verifies:

```text
JWT
 ↓
user_id
 ↓
role
 ↓
MEDIATER?
```

If:

```text
role != MEDIATER
```

reject the connection for mediator-specific events.

---

# 9. Mediater starts delivery

Suppose:

```text
delivery_id = 7003
```

Mediator presses:

```text
START DELIVERY
```

Backend verifies:

```text
delivery 7003
      ↓
mediater_id = M200
      ↓
JWT user = M200
```

If valid:

```text
socket.join("delivery:7003")
```

Now the mediator is connected to:

```text
delivery:7003
```

---

# 10. What is a Socket.IO room?

This is one of the most useful concepts for your project.

Imagine:

```text
delivery:7003
```

is a private room.

Inside it:

```text
                 delivery:7003
                       │
          ┌────────────┼────────────┐
          │            │            │
       Mediater     User 1       User 2
        M200        TRK10001     TRK10002
```

Since both packages are in the same delivery:

```text
7003
```

both users can receive the same vehicle location.

---

# 11. User tracking connection

User opens:

```text
TRK10001
```

Frontend first calls a REST API:

```http
GET /tracking/TRK10001
```

This is important.

Don't make WebSocket responsible for everything.

REST gives you the **initial state**.

For example:

```json
{
  "tracking_number": "TRK10001",
  "order_id": 10001,
  "status": "IN_TRANSIT",
  "location": "Vijayawada",
  "delivery_id": 7003,
  "mediater_id": 200,
  "coordinates": {
    "latitude": 16.5062,
    "longitude": 80.6480
  }
}
```

The frontend displays this immediately.

Then WebSocket takes over for live updates.

---

# 12. User then joins the tracking room

Frontend sends:

```text
track:subscribe
```

with:

```json
{
  "tracking_number": "TRK10001"
}
```

Backend performs:

```text
TRK10001
    ↓
order_id 10001
    ↓
current inventory 5003
    ↓
current delivery 7003
    ↓
Authorization
    ↓
socket.join("delivery:7003")
```

Now the user is listening to:

```text
delivery:7003
```

---

# 13. Very important security check

Suppose:

```text
User A → TRK10001
```

and:

```text
User B → TRK10002
```

User A should not be able to simply send:

```json
{
  "delivery_id": 7003
}
```

and access arbitrary deliveries.

The server should resolve:

```text
tracking_number
        ↓
order
        ↓
current delivery
```

and verify that the authenticated user owns that order.

So:

```text
User JWT
   +
TRK10001
   ↓
Does User own TRK10001?
   │
   ├── NO → reject
   │
   └── YES
         ↓
      delivery 7003
         ↓
      join room
```

---

# 14. Now GPS starts flowing

Mediator's phone gets:

```text
Latitude
Longitude
Speed
Heading
Accuracy
Timestamp
```

For example:

```json
{
  "latitude": 16.5062,
  "longitude": 80.6480,
  "speed": 48.5,
  "heading": 132.4,
  "accuracy": 5.2
}
```

Mediator sends:

```text
location:update
```

---

# 15. Backend receives it

Backend already knows:

```text
socket → M200
M200 → Delivery 7003
```

So it creates:

```json
{
  "delivery_id": 7003,
  "mediater_id": 200,
  "latitude": 16.5062,
  "longitude": 80.6480,
  "speed": 48.5,
  "heading": 132.4,
  "accuracy": 5.2,
  "timestamp": "..."
}
```

Then stores the location in MongoDB.

---

# 16. MongoDB

Your MongoDB document:

```json
{
  "delivery_id": 7003,
  "mediater_id": 200,
  "coordinates": {
    "type": "Point",
    "coordinates": [
      80.6480,
      16.5062
    ]
  },
  "speed": 48.5,
  "heading": 132.4,
  "accuracy": 5.2,
  "updated_at": "2026-08-23T10:30:20Z"
}
```

Remember:

```text
coordinates:
[longitude, latitude]
```

---

# 17. Then backend broadcasts

After storing:

```text
MongoDB
   ↓
Socket.IO
   ↓
delivery:7003
```

Backend emits:

```text
location:updated
```

to:

```text
delivery:7003
```

Every authorized user in that room receives it.

---

# 18. What the user receives

The user's browser/app receives:

```json
{
  "delivery_id": 7003,
  "latitude": 16.5062,
  "longitude": 80.6480,
  "speed": 48.5,
  "heading": 132.4,
  "accuracy": 5.2,
  "timestamp": "2026-08-23T10:30:20Z"
}
```

The frontend then does:

```text
new coordinates
      ↓
move marker
      ↓
map updates
```

That's your live tracking.

---

# 19. The complete real-time loop

This is the most important diagram:

```text
                MEDIATER APP
                     │
                     │
                  GPS API
                     │
                     ▼
              location:update
                     │
                     ▼
              ┌──────────────┐
              │ Socket.IO    │
              │ Server       │
              └──────┬───────┘
                     │
             Verify JWT
                     │
             Identify mediator
                     │
             Identify delivery
                     │
             ┌───────┴────────┐
             │                │
             ▼                ▼
          MongoDB          Socket.IO
        save location      broadcast
                              │
                              ▼
                       delivery:7003
                              │
                    ┌─────────┴─────────┐
                    │                   │
                    ▼                   ▼
                 USER 1              USER 2
                TRK10001            TRK10002
                    │                   │
                    ▼                   ▼
                  MAP                 MAP
```

---

# 20. REST + WebSocket together

Don't try to do everything with WebSockets.

Use:

### REST

For:

```text
Login
Create order
Payment
Get order
Get shipment
Get initial tracking state
Get history
Admin operations
```

### WebSocket

For:

```text
Live GPS
Delivery status changes
Real-time notifications
Mediator availability
```

So:

```text
REST = request/response
WebSocket = continuous real-time communication
```

---

# 21. Frontend implementation

For your **user frontend**, conceptually:

```javascript
const socket = io(API_URL, {
    auth: {
        token: userJWT
    }
});

socket.on("connect", () => {
    console.log("Connected");
});

socket.emit("track:subscribe", {
    tracking_number: "TRK10001"
});

socket.on("location:updated", (data) => {
    console.log(data);

    updateMarker(
        data.latitude,
        data.longitude
    );
});
```

The frontend doesn't need to know:

```text
inventory_id
```

and ideally doesn't need to manually manage:

```text
delivery_id
```

The backend resolves that.

---

# 22. Mediater frontend

The mediator app does:

```javascript
const socket = io(API_URL, {
    auth: {
        token: mediatorJWT
    }
});

socket.emit("delivery:start", {
    delivery_id: 7003
});
```

Then GPS:

```javascript
navigator.geolocation.watchPosition((position) => {

    socket.emit("location:update", {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        speed: position.coords.speed,
        heading: position.coords.heading,
        accuracy: position.coords.accuracy
    });

});
```

The important part is:

**Don't send** **`mediater_id`** **from the frontend.**

The JWT identifies the mediator.

And the backend knows which delivery that mediator is currently operating.

---

# 23. How frequently should you send GPS?

Don't do:

```text
every 1ms
```

or even necessarily every second.

A practical starting point:

```text
Every 3–5 seconds
```

or:

```text
when moved more than 10–20 meters
```

For example:

```text
GPS update
     ↓
Has moved > 15m?
     │
 ┌───┴───┐
NO      YES
│         │
Don't     Send
send      location
```

This saves:

- mobile battery
- bandwidth
- server processing
- MongoDB writes

---

# 24. What happens if the mediator loses internet?

This is important for real courier systems.

Suppose:

```text
Mediator
     ↓
Internet lost
```

The app should temporarily store the last GPS points locally.

When connection returns:

```text
Internet restored
       ↓
Socket reconnects
       ↓
Send latest location
```

Socket.IO automatically helps with reconnection, but you should still design your mobile app to handle offline GPS data gracefully.

---

# 25. What happens if the user opens tracking after the mediator is already moving?

This is why I recommended REST + WebSocket.

User opens:

```text
TRK10001
```

First:

```text
GET /tracking/TRK10001
```

Backend gets the **latest MongoDB location**.

User immediately sees:

```text
Vijayawada
🚚
```

Then:

```text
WebSocket
   ↓
subscribe
```

From that point:

```text
location:updated
location:updated
location:updated
...
```

arrives continuously.

---

# 26. What happens when delivery changes?

This is where your earlier `delivery_id` concern matters.

Suppose:

```text
TRK10001
```

was:

```text
delivery 7001
```

then gets combined:

```text
inventory 5003
```

and assigned:

```text
delivery 7003
```

The user doesn't need to reconnect manually.

Backend can send:

```text
delivery:changed
```

```json
{
  "tracking_number": "TRK10001",
  "old_delivery_id": 7001,
  "new_delivery_id": 7003
}
```

Then the server moves the user's subscription:

```text
leave delivery:7001
join delivery:7003
```

So tracking continues seamlessly.

---

# 27. Even better: use a tracking room

There's an architectural improvement I recommend for your project.

Instead of having the user subscribe directly to:

```text
delivery:7003
```

you can have a permanent tracking room:

```text
tracking:TRK10001
```

Then:

```text
User 1
   ↓
tracking:TRK10001
```

The backend internally knows:

```text
TRK10001
      ↓
current delivery = 7003
```

When delivery changes:

```text
7003 → 7004
```

the user remains subscribed to:

```text
tracking:TRK10001
```

This is **even cleaner for your application**.

---

# 28. Recommended room architecture

Use two types of rooms:

### Mediator/delivery room

```text
delivery:7003
```

Used internally for the active delivery.

### Customer tracking room

```text
tracking:TRK10001
```

Used by the customer.

So:

```text
                  Delivery 7003
                       │
                       │ GPS
                       ▼
                 Socket Server
                       │
             ┌─────────┴─────────┐
             │                   │
             ▼                   ▼
       tracking:TRK10001   tracking:TRK10002
             │                   │
             ▼                   ▼
           User 1              User 2
```

Both customers can receive the same location.

---

# 29. When delivery changes

Before:

```text
TRK10001
   ↓
Delivery 7003
   ↓
Mediator 200
```

After:

```text
TRK10001
   ↓
Delivery 7004
   ↓
Mediator 301
```

But:

```text
tracking:TRK10001
```

**doesn't change.**

This is why I strongly recommend the tracking room based on the permanent tracking number.

---

# 30. The events I'd use

Your Delivery Service WebSocket can have these events:

### Mediator → Server

```text
delivery:start
location:update
delivery:arrive
delivery:complete
```

### User → Server

```text
tracking:subscribe
tracking:unsubscribe
```

### Server → User

```text
location:updated
delivery:status
delivery:changed
tracking:ended
```

---

# 31. Example complete event sequence

For:

```text
TRK10001
```

the sequence is:

```text
USER
 │
 │ tracking:subscribe
 ▼
SERVER
 │
 │ validate JWT
 │ validate TRK10001
 │
 ▼
tracking:TRK10001
```

Mediator:

```text
MEDIATER
 │
 │ delivery:start
 │ delivery_id = 7003
 ▼
SERVER
```

Then:

```text
MEDIATER
 │
 │ location:update
 ▼
SERVER
 │
 ├── MongoDB
 │
 └── tracking:TRK10001
          │
          ▼
        USER
          │
          ▼
        MAP
```

Repeated:

```text
GPS
 ↓
WebSocket
 ↓
MongoDB
 ↓
WebSocket broadcast
 ↓
Map
```

---

# 32. What your backend should NOT do

Don't make the frontend repeatedly do:

```text
GET /tracking/TRK10001
GET /tracking/TRK10001
GET /tracking/TRK10001
GET /tracking/TRK10001
...
```

every second.

That's polling.

Your project specifically wants real-time tracking, so:

```text
Initial state → REST
Live updates → WebSocket
```

is the right approach.

---

# 33. One more important thing: don't broadcast every raw GPS update blindly

You can eventually optimize:

```text
Mediator GPS
     ↓
Backend
     ↓
Validate
     ↓
Store MongoDB
     ↓
Broadcast
```

For V1, that's fine.

Later you can add:

```text
GPS
 ↓
Filter accuracy
 ↓
Filter movement
 ↓
Store
 ↓
Broadcast
```

For example:

```text
accuracy > 50m
```

might be rejected.

---

# 34. Your final architecture

```text
                         ┌─────────────────────┐
                         │      API GATEWAY    │
                         └──────────┬──────────┘
                                    │
                 ┌──────────────────┴──────────────────┐
                 │                                     │
                 ▼                                     ▼
           REST APIs                              WebSocket
                 │                                     │
                 │                              Socket.IO Server
                 │                                     │
        ┌────────┴────────┐                    ┌───────┴────────┐
        │                 │                    │                │
      USER              MEDIATER              USER           MEDIATER
      APP                APP                  Socket           Socket
        │                 │                    │                │
        │                 │                    │                │
        │                 │                    │       GPS      │
        │                 │                    │◄───────────────┤
        │                 │                    │                │
        │                 │                    │                │
        │                 └──────────┐         │                │
        │                            ▼         │                │
        │                      DELIVERY SERVICE│                │
        │                            │         │                │
        │                            ▼         │                │
        │                         MongoDB      │                │
        │                            │         │                │
        │                            └─────────┴────────────────┘
        │
        ▼
      LIVE MAP
```

## The core rule to remember

```text
REST:
"Where is my package right now?"

WebSocket:
"Tell me whenever my package's location changes."

Mediator WebSocket:
"Here is my latest GPS position."

Backend:
"I know which delivery and tracking numbers this mediator is currently handling."

MongoDB:
"Store the latest/previous GPS positions."

User WebSocket:
"Send me the updates for TRK10001."

Frontend:
"Move the vehicle marker on the map."
```

And the most important identifier design remains:

```text
TRK10001
     │
     │ permanent
     ▼
   ORDER
     │
     │ current
     ▼
 INVENTORY
     │
     │ current
     ▼
 DELIVERY
     │
     │ current
     ▼
 MEDIATER
     │
     │ continuously changing
     ▼
   GPS
```

That gives you **continuous tracking even when packages are merged into different inventories and moved through different deliveries**, without the customer ever having to care that `delivery_id` changed.