Yes — this is the **right question to solve before you start coding**, because your current `delivery_id` design has a potential problem.

The key idea is:

> **`order_id`** **/ tracking number belongs permanently to the customer's package.** **`delivery_id`** **belongs to a particular movement/transport leg.**

Therefore, **do NOT use** **`delivery_id`** **as the customer's permanent tracking ID.**

For your system, the customer should permanently track using the **`order_id`** **(or a dedicated tracking number)**.

A delivery can change many times during the journey.

---

# 1. Your exact problem

Suppose:

```text
USER 1
Visakhapatnam → Chennai

USER 2
Hyderabad → Chennai
```

Initially:

```text
User 1
   ↓
Mediator A
   ↓
Visakhapatnam Inventory
```

and:

```text
User 2
   ↓
Mediator B
   ↓
Hyderabad Inventory
```

Then both packages eventually reach:

```text
              Vijayawada
                  │
          ┌───────┴───────┐
          │               │
       Order 1          Order 2
      VSKP→Chennai      HYD→Chennai
          │               │
          └───────┬───────┘
                  ▼
          Combined Inventory
                  │
                  ▼
             Mediator C
                  │
                  ▼
               Chennai
```

If you use:

```text
delivery_id = 1001
```

as the customer's tracking ID, you're going to have problems because the packages can have different delivery legs.

---

# 2. The solution

You need to distinguish **four different identities**:

```text
ORDER
INVENTORY
DELIVERY
LIVE LOCATION
```

They are not the same thing.

---

# 3. ORDER = permanent customer tracking identity

When the user creates an order:

```text
order_id = 10001
```

That order ID **never changes**.

You can expose a friendly tracking number:

```text
tracking_number = TRK10001
```

Conceptually:

```text
ORDER ID
10001

TRACKING NUMBER
TRK10001
```

The customer always uses:

```text
TRK10001
```

to track the package.

---

# 4. INVENTORY = temporary grouping

Inventory represents:

> "Which packages are currently grouped together at a particular location and are being prepared for the next movement?"

For example:

```text
inventory_id = 5001
```

contains:

```text
orders = [
    10001,
    10002,
    10005
]
```

That inventory can change.

Packages can enter:

```text
INVENTORY 5001
```

and leave it.

Therefore:

```text
inventory_id
```

is **not** a permanent tracking identifier.

---

# 5. DELIVERY = one transportation movement

This is the critical part.

A delivery should represent **one movement/assignment**.

For example:

```text
delivery_id = 7001
```

could mean:

```text
Vijayawada → Chennai
Mediator 25
Inventory 5001
```

Once that journey finishes, that delivery ends.

Another delivery can then be created:

```text
delivery_id = 7002
```

for:

```text
Chennai → Final destination
```

Therefore:

```text
ORDER ID       = permanent
INVENTORY ID   = temporary grouping
DELIVERY ID    = movement/leg
GPS LOCATION   = current physical position
```

---

# 6. Your complete example

Let's take your exact scenario.

## User 1

```text
Visakhapatnam → Chennai
```

User creates:

```text
order_id = 10001
tracking_number = TRK10001
```

## User 2

```text
Hyderabad → Chennai
```

User creates:

```text
order_id = 10002
tracking_number = TRK10002
```

---

# 7. Initial state

```text
ORDER 10001
VSKP → Chennai

ORDER 10002
HYD → Chennai
```

They are completely independent.

---

# 8. Pickup from User 1

Mediator comes to User 1.

```text
Mediator M101
```

The mediator scans:

```text
TRK10001
```

System validates:

```text
order_id = 10001
```

Then:

```text
ORDER 10001
status = PICKED_UP
```

---

# 9. Pickup from User 2

Mediator M102 picks up:

```text
TRK10002
```

System:

```text
ORDER 10002
status = PICKED_UP
```

---

# 10. First inventories

User 1 package:

```text
inventory_id = 5001

location = Visakhapatnam

orders = [10001]
```

User 2 package:

```text
inventory_id = 5002

location = Hyderabad

orders = [10002]
```

So:

```text
Inventory 5001
VSKP
└── Order 10001

Inventory 5002
HYD
└── Order 10002
```

---

# 11. First deliveries

Suppose:

```text
Delivery 7001
VSKP → Vijayawada
Mediator M101
Inventory 5001
```

And:

```text
Delivery 7002
HYD → Vijayawada
Mediator M102
Inventory 5002
```

Now notice:

```text
Order 10001
   ↓
Delivery 7001

Order 10002
   ↓
Delivery 7002
```

The customer still tracks:

```text
TRK10001
TRK10002
```

not:

```text
7001
7002
```

---

# 12. Live GPS

Mediator M101 sends:

```json
{
  "delivery_id": 7001,
  "mediater_id": 101,
  "coordinates": [83.2185, 17.6868]
}
```

Mediator M102 sends:

```json
{
  "delivery_id": 7002,
  "mediater_id": 102,
  "coordinates": [78.4867, 17.3850]
}
```

MongoDB knows:

```text
Delivery 7001 → Mediator 101 → GPS
Delivery 7002 → Mediator 102 → GPS
```

---

# 13. Both reach Vijayawada

Now:

```text
Delivery 7001
VSKP → Vijayawada
```

finishes.

And:

```text
Delivery 7002
HYD → Vijayawada
```

finishes.

Both packages arrive at Vijayawada.

---

# 14. Packages are combined

Now admin creates:

```text
inventory_id = 5003
```

with:

```text
location = Vijayawada

orders = [
    10001,
    10002
]
```

Now:

```text
Vijayawada Inventory 5003
│
├── Order 10001
│   VSKP → Chennai
│
└── Order 10002
    HYD → Chennai
```

**This is completely fine.**

Their `order_id` does not change.

Their tracking numbers do not change.

---

# 15. New delivery

Admin assigns:

```text
Mediator M200
```

to transport:

```text
Vijayawada → Chennai
```

Create:

```text
delivery_id = 7003
```

Now:

```text
Delivery 7003
│
├── inventory_id = 5003
├── mediator_id = M200
└── Vijayawada → Chennai
```

This delivery contains:

```text
Order 10001
Order 10002
```

---

# 16. This is where your original schema needs one change

You originally had:

```text
delivery
- id
- mediater_id
- inventory_id
```

This is fine if:

> one delivery transports one inventory batch.

But the relationship is:

```text
DELIVERY
   ↓
INVENTORY
   ↓
ORDERS
```

So:

```text
7003
 ↓
5003
 ↓
[10001,10002]
```

This solves your problem.

---

# 17. User 1 tracking

User 1 asks:

```text
GET /tracking/TRK10001
```

Backend finds:

```text
TRK10001
 ↓
order_id = 10001
 ↓
current inventory = 5003
 ↓
current delivery = 7003
 ↓
mediator = M200
 ↓
GPS = MongoDB
```

Therefore user sees:

```text
Vijayawada
      🚚
      │
      │
      ▼
   Chennai
```

---

# 18. User 2 tracking

User 2 asks:

```text
GET /tracking/TRK10002
```

Backend:

```text
TRK10002
 ↓
order_id = 10002
 ↓
current inventory = 5003
 ↓
current delivery = 7003
 ↓
mediator = M200
 ↓
GPS
```

User 2 sees **the exact same mediator**.

That's correct because both packages are physically inside the same vehicle.

---

# 19. Now suppose User 1 gets separated

Imagine User 1's package reaches Chennai first and is put into:

```text
inventory_id = 5004
```

while User 2 remains in:

```text
inventory_id = 5003
```

Then:

```text
Order 10001
   ↓
Inventory 5004

Order 10002
   ↓
Inventory 5003
```

Later:

```text
Order 10001
   ↓
Delivery 7004
   ↓
Final delivery
```

while:

```text
Order 10002
   ↓
Delivery 7005
```

Again, nothing happens to:

```text
TRK10001
TRK10002
```

Those remain permanent.

---

# 20. The key relationship

Your system should logically behave like:

```text
ORDER
  │
  │ moves through
  ▼
INVENTORY
  │
  │ assigned to
  ▼
DELIVERY
  │
  │ operated by
  ▼
MEDIATER
  │
  │ sends
  ▼
GPS LOCATION
```

And throughout the entire lifecycle:

```text
ORDER ID = CONSTANT
```

while:

```text
INVENTORY ID = CHANGES
DELIVERY ID = CHANGES
MEDIATER ID = CHANGES
GPS = CHANGES CONTINUOUSLY
```

This is the fundamental answer to your doubt.

---

# 21. One additional field you should add

Your `delivery` table currently has:

```text
id
mediater_id
inventory_id
status
location
created_at
updated_at
```

That's okay.

Your `inventory` has:

```text
id
location
orders
mediater_id
is_final_stop
...
```

But when an inventory moves between delivery legs, you need to know its current delivery.

So I'd add:

```text
current_delivery_id
```

to inventory.

Your final inventory becomes:

```text
inventory
--------------------------------
id
location
orders
mediater_id
current_delivery_id
is_final_stop
recieved_at
released_at
created_at
updated_at
```

Example:

```text
inventory_id = 5003
location = Vijayawada
orders = [10001,10002]
mediater_id = 200
current_delivery_id = 7003
is_final_stop = false
```

This makes lookup much easier.

---

# 22. Complete project flow

Now let's build the **entire system from the moment a user registers until delivery**.

---

## STEP 1 — User registration/login

User opens your application.

```text
Phone Number
     ↓
Auth Service
     ↓
Generate OTP
     ↓
Verify OTP
     ↓
JWT
     ↓
User App
```

Auth:

```text
id = 501
phonenumber = +91XXXXXXXXXX
```

User service:

```text
user-main

id = 501
name = Rahul
role = USER
is_active = true
```

---

# STEP 2 — User adds address

User adds:

```text
Chennai
```

`user-address`:

```text
id = 10
user_id = 501
city = Chennai
state = Tamil Nadu
country = India
pincode = 600001
latitude = 13.0827
longitude = 80.2707
type = HOME
```

---

# STEP 3 — Create order

User selects:

```text
FROM:
Visakhapatnam

TO:
Chennai
```

Order service creates:

```text
order_id = 10001
```

```text
user_id = 501
sender_address_id = 20
recieved_address_id = 10
payment_id = 9001
status = CREATED
```

---

# STEP 4 — Payment

Payment service:

```text
payment_id = 9001

user_id = 501
order_id = 10001
amount = 500
mode = UPI
status = SUCCESS
transaction_id = TXN123456
```

Order becomes:

```text
CONFIRMED
```

---

# STEP 5 — Pickup assignment

Admin sees:

```text
Order 10001
Visakhapatnam → Chennai
```

Admin assigns mediator:

```text
M101
```

Mediator receives:

```text
Pickup:
Order TRK10001
Location:
Visakhapatnam
```

---

# STEP 6 — Mediator scans package

Mediator scans:

```text
TRK10001
```

Backend:

```text
tracking_number
       ↓
order_id
       ↓
10001
```

Order:

```text
PICKED_UP
```

---

# STEP 7 — First inventory

Inventory created:

```text
inventory_id = 5001

location = Visakhapatnam
orders = [10001]
mediater_id = M101
is_final_stop = false
```

---

# STEP 8 — First delivery

Delivery created:

```text
delivery_id = 7001

mediater_id = M101
inventory_id = 5001
status = STARTED
location = Visakhapatnam
```

---

# STEP 9 — Live GPS starts

Mediator app starts GPS.

Every few seconds:

```text
Mediator App
     ↓
GPS
     ↓
Delivery Service
     ↓
MongoDB
```

MongoDB:

```json
{
  "delivery_id": 7001,
  "mediater_id": "M101",
  "coordinates": {
    "type": "Point",
    "coordinates": [83.2185, 17.6868]
  },
  "speed": 45,
  "heading": 120,
  "updated_at": "..."
}
```

---

# STEP 10 — User opens tracking

User doesn't request:

```text
/tracking/7001
```

Instead:

```text
/tracking/TRK10001
```

Backend:

```text
TRK10001
 ↓
Order 10001
 ↓
Inventory 5001
 ↓
Delivery 7001
 ↓
MongoDB
 ↓
GPS
```

This is the important architecture.

---

# STEP 11 — Reaches Vijayawada

Delivery 7001 finishes:

```text
status = COMPLETED
```

Inventory 5001:

```text
released_at = ...
```

Order:

```text
IN_TRANSIT
```

---

# STEP 12 — New inventory

At Vijayawada:

```text
inventory_id = 5003
```

Now:

```text
orders = [10001]
location = Vijayawada
```

---

# STEP 13 — Another order joins

User 2 has:

```text
order_id = 10002
tracking_number = TRK10002
```

His package also reaches Vijayawada.

Now inventory 5003 becomes:

```text
inventory_id = 5003

location = Vijayawada

orders = [
    10001,
    10002
]
```

---

# STEP 14 — New delivery

Admin assigns:

```text
mediater_id = M200
```

Delivery:

```text
delivery_id = 7003

mediater_id = M200
inventory_id = 5003
status = STARTED
location = Vijayawada
```

Inventory:

```text
current_delivery_id = 7003
mediater_id = M200
```

---

# STEP 15 — Live tracking continues

Mediator M200's phone sends:

```text
GPS
 ↓
Delivery 7003
 ↓
MongoDB
```

MongoDB:

```text
delivery_id = 7003
```

User 1:

```text
TRK10001
 ↓
10001
 ↓
5003
 ↓
7003
 ↓
M200
 ↓
GPS
```

User 2:

```text
TRK10002
 ↓
10002
 ↓
5003
 ↓
7003
 ↓
M200
 ↓
GPS
```

Both see the same vehicle.

---

# 16. Then final destination

Mediator reaches Chennai.

Inventory:

```text
is_final_stop = true
```

Orders:

```text
10001
10002
```

are separated into final-delivery assignments.

For example:

```text
Order 10001
 ↓
Delivery 7004
 ↓
Mediator M301
 ↓
Customer 1
```

and:

```text
Order 10002
 ↓
Delivery 7005
 ↓
Mediator M302
 ↓
Customer 2
```

Now users see different mediators.

---

# 17. Final tracking architecture

Your user's tracking request should therefore be:

```text
USER
 │
 │ TRK10001
 ▼
ORDER SERVICE
 │
 │ order_id = 10001
 ▼
INVENTORY SERVICE
 │
 │ current_inventory_id = 5003
 ▼
DELIVERY SERVICE
 │
 │ current_delivery_id = 7003
 ▼
MongoDB
 │
 │ GPS for delivery 7003
 ▼
USER APP
 │
 ▼
LIVE MAP
```

---

# 18. What changes and what doesn't

This is the table you should keep in mind while coding:

| VariableExampleChanges? |                                    |                |
| ----------------------- | ---------------------------------- | -------------- |
| `user_id`               | `501`                              | ❌ No           |
| `order_id`              | `10001`                            | ❌ No           |
| `tracking_number`       | `TRK10001`                         | ❌ No           |
| `payment_id`            | `9001`                             | ❌ No           |
| `inventory_id`          | `5001 → 5003 → 5004`               | ✅ Yes          |
| `delivery_id`           | `7001 → 7003 → 7004`               | ✅ Yes          |
| `mediater_id`           | `M101 → M200 → M301`               | ✅ Yes          |
| `location`              | `VSKP → Vijayawada → Chennai`      | ✅ Yes          |
| `GPS coordinates`       | constantly changing                | ✅ Continuously |
| `order.status`          | `CREATED → IN_TRANSIT → DELIVERED` | ✅ Yes          |

This is exactly how you solve the tracking problem.

---

# 19. One final change to your schema

With this flow, I recommend your **final schemas** have these relationships:

### ORDER

```text
order
--------------------------------
id
user_id
sender_address_id
recieved_address_id
payment_id
status
created_at
updated_at
```

### INVENTORY

```text
inventory
--------------------------------
id
location
orders
mediater_id
current_delivery_id
is_final_stop
recieved_at
released_at
created_at
updated_at
```

### DELIVERY

```text
delivery
--------------------------------
id
mediater_id
inventory_id
status
location
created_at
updated_at
```

### MONGODB

```text
delivery-location
--------------------------------
delivery_id
mediater_id
coordinates
speed
heading
accuracy
updated_at
```

The critical chain is therefore:

```text
TRK10001
    │
    ▼
ORDER 10001
    │
    ▼
INVENTORY 5003
    │
    ▼
DELIVERY 7003
    │
    ▼
MEDIATER M200
    │
    ▼
GPS
    │
    ▼
LIVE MAP
```

And when the package moves again:

```text
TRK10001
    │
    ▼
ORDER 10001                    ← SAME
    │
    ▼
INVENTORY 5004                ← NEW
    │
    ▼
DELIVERY 7004                 ← NEW
    │
    ▼
MEDIATER M301                 ← NEW
    │
    ▼
GPS                            ← NEW LOCATION
```

**So the customer never needs to know or care about inventory IDs or delivery IDs.** They always use `tracking_number`. Your backend dynamically resolves the package's **current inventory → current delivery → current mediator → current GPS location**. That is the cleanest model for the courier system you're building.