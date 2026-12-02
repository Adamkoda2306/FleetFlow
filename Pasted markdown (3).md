Below is the **final schema** based strictly on your architecture and the service names you defined. I am not introducing Redis, PostgreSQL, Kafka, RabbitMQ, or any additional database.

Your stack will be:

- **MySQL** → AUTH, USER, PAYMENT, NOTIFICATION, ORDER, DELIVERY, INVENTORY
- **MongoDB** → only continuously changing live GPS/location data for DELIVERY

---

# 1. AUTH SERVICE — MySQL

### `auth`

| FieldTypeDescription |              |                        |
| -------------------- | ------------ | ---------------------- |
| `id`                 | BIGINT       | Primary key            |
| `name`               | VARCHAR(100) | User name              |
| `email`              | VARCHAR(255) | Admin email / optional |
| `password`           | VARCHAR(255) | Hashed password        |
| `phonenumber`        | VARCHAR(20)  | Phone number           |
| `otp`                | VARCHAR(255) | Hashed OTP             |
| `otp_expires_at`     | DATETIME     | OTP expiration         |
| `created_at`         | DATETIME     | Created timestamp      |
| `updated_at`         | DATETIME     | Updated timestamp      |

### Purpose

```text
USER      → Phone + OTP
MEDIATER  → Phone + OTP
ADMIN     → Email + Password
```

`password` and `otp` can be nullable depending on the login method.

---

# 2. USER SERVICE — MySQL

This service contains **three tables**.

## `user-main`

| FieldTypeDescription |              |                         |
| -------------------- | ------------ | ----------------------- |
| `id`                 | BIGINT       | Primary key             |
| `name`               | VARCHAR(100) | Full name               |
| `email`              | VARCHAR(255) | Email                   |
| `phonenumber`        | VARCHAR(20)  | Phone number            |
| `role`               | ENUM         | USER / MEDIATER / ADMIN |
| `is_active`          | BOOLEAN      | Account active/inactive |
| `fcm_token`          | TEXT         | Push notification token |
| `created_at`         | DATETIME     | Created timestamp       |
| `updated_at`         | DATETIME     | Updated timestamp       |

### `role`

```text
USER
MEDIATER
ADMIN
```

---

## `user-history`

| FieldTypeDescription |              |                         |
| -------------------- | ------------ | ----------------------- |
| `id`                 | BIGINT       | Primary key             |
| `user_id`            | BIGINT       | User ID                 |
| `status`             | VARCHAR/ENUM | Order/shipment status   |
| `payment_status`     | VARCHAR/ENUM | Payment status          |
| `payment_id`         | BIGINT       | Payment ID              |
| `order_id`           | BIGINT       | Order ID                |
| `recieved_at`        | DATETIME     | Received/delivered time |
| `order_at`           | DATETIME     | Order time              |
| `created_at`         | DATETIME     | Created timestamp       |
| `updated_at`         | DATETIME     | Updated timestamp       |

This is essentially the user's order/shipment history.

---

## `user-address`

| FieldTypeDescription |               |                        |
| -------------------- | ------------- | ---------------------- |
| `id`                 | BIGINT        | Primary key            |
| `user_id`            | BIGINT        | User ID                |
| `address_line1`      | VARCHAR(255)  | Address                |
| `address_line2`      | VARCHAR(255)  | Additional address     |
| `city`               | VARCHAR(100)  | City                   |
| `state`              | VARCHAR(100)  | State                  |
| `country`            | VARCHAR(100)  | Country                |
| `pincode`            | VARCHAR(10)   | Postal code            |
| `latitude`           | DECIMAL(10,7) | Latitude               |
| `longitude`          | DECIMAL(10,7) | Longitude              |
| `type`               | ENUM          | HOME / OFFICE / OTHERS |
| `created_at`         | DATETIME      | Created timestamp      |
| `updated_at`         | DATETIME      | Updated timestamp      |

### `type`

```text
HOME
OFFICE
OTHERS
```

Default country:

```text
India
```

---

# 3. PAYMENT SERVICE — MySQL

## `payment`

| FieldTypeDescription |               |                        |
| -------------------- | ------------- | ---------------------- |
| `id`                 | BIGINT        | Primary key            |
| `user_id`            | BIGINT        | User who paid          |
| `order_id`           | BIGINT        | Related order          |
| `status`             | ENUM          | Payment status         |
| `amount`             | DECIMAL(10,2) | Amount                 |
| `mode`               | ENUM          | UPI / CARD / CASH      |
| `transaction_id`     | VARCHAR(255)  | Payment transaction ID |
| `created_at`         | DATETIME      | Created timestamp      |

### `status`

```text
PENDING
SUCCESS
FAILED
REFUNDED
```

### `mode`

```text
UPI
CARD
CASH
```

---

# 4. NOTIFICATION SERVICE — MySQL

## `notification`

| FieldTypeDescription |              |                               |
| -------------------- | ------------ | ----------------------------- |
| `id`                 | BIGINT       | Primary key                   |
| `recipient_id`       | BIGINT       | User receiving notification   |
| `title`              | VARCHAR(255) | Notification title            |
| `message`            | TEXT         | Notification message          |
| `is_sent`            | BOOLEAN      | Whether notification was sent |
| `created_at`         | DATETIME     | Created timestamp             |

Example:

```text
recipient_id: 101

title:
"Package is out for delivery"

message:
"Your package TRK10001 is out for delivery."

is_sent:
true
```

---

# 5. ORDER SERVICE — MySQL

## `order`

| FieldTypeDescription  |          |                   |
| --------------------- | -------- | ----------------- |
| `id`                  | BIGINT   | Primary key       |
| `user_id`             | BIGINT   | Customer          |
| `sender_address_id`   | BIGINT   | Sender address    |
| `recieved_address_id` | BIGINT   | Receiver address  |
| `payment_id`          | BIGINT   | Payment           |
| `status`              | ENUM     | Order status      |
| `created_at`          | DATETIME | Created timestamp |
| `updated_at`          | DATETIME | Updated timestamp |

### `status`

```text
CREATED
CONFIRMED
PICKED_UP
IN_TRANSIT
OUT_FOR_DELIVERY
DELIVERED
CANCELLED
FAILED
```

### Important

There is **no** **`location`** **field here**.

The order doesn't need to continuously know GPS coordinates.

The location is handled by the Delivery Service.

---

# 6. DELIVERY SERVICE — MySQL

## `delivery`

| FieldTypeDescription |              |                   |
| -------------------- | ------------ | ----------------- |
| `id`                 | BIGINT       | Primary key       |
| `mediater_id`        | BIGINT       | Assigned mediator |
| `inventory_id`       | BIGINT       | Inventory batch   |
| `status`             | ENUM         | Delivery status   |
| `location`           | VARCHAR(100) | Current city/hub  |
| `created_at`         | DATETIME     | Created timestamp |
| `updated_at`         | DATETIME     | Updated timestamp |

### `status`

```text
ASSIGNED
STARTED
IN_TRANSIT
ARRIVED
COMPLETED
FAILED
CANCELLED
```

### Example

```text
id: 501
mediater_id: 25
inventory_id: 1001
status: IN_TRANSIT
location: Vijayawada
```

This means:

> Mediator 25 is currently transporting inventory batch 1001 and the shipment is currently considered to be around Vijayawada.

---

# 7. DELIVERY SERVICE — MongoDB

This is the **real-time tracking database**.

## `delivery-location`

Each GPS update is stored here.

```json
{
  "_id": "ObjectId(...)",
  "delivery_id": 501,
  "mediater_id": 25,
  "coordinates": {
    "type": "Point",
    "coordinates": [80.6480, 16.5062]
  },
  "speed": 47.5,
  "heading": 132.4,
  "accuracy": 5.2,
  "updated_at": "2026-08-23T10:30:20Z"
}
```

### Coordinates

Always:

```text
[longitude, latitude]
```

Example:

```text
[80.6480, 16.5062]
```

not:

```text
[16.5062, 80.6480]
```

---

## MongoDB index

Create a:

```text
2dsphere
```

index on:

```text
coordinates
```

This allows you to perform geographical queries later.

---

# 8. INVENTORY SERVICE — MySQL

## `inventory`

| FieldTypeDescription |              |                                        |
| -------------------- | ------------ | -------------------------------------- |
| `id`                 | BIGINT       | Primary key                            |
| `location`           | VARCHAR(100) | Current warehouse/city                 |
| `orders`             | JSON         | Array of order IDs                     |
| `mediater_id`        | BIGINT       | Assigned mediator                      |
| `is_final_stop`      | BOOLEAN      | Whether this is final destination stop |
| `recieved_at`        | DATETIME     | Received at warehouse                  |
| `released_at`        | DATETIME     | Released from warehouse                |
| `created_at`         | DATETIME     | Created timestamp                      |
| `updated_at`         | DATETIME     | Updated timestamp                      |

### Example

```json
{
  "id": 1001,
  "location": "Chennai",
  "orders": [101, 102, 103, 104],
  "mediater_id": 25,
  "is_final_stop": false,
  "recieved_at": "2026-08-23 09:00:00",
  "released_at": "2026-08-23 11:00:00"
}
```

---

# 9. Complete database overview

## MySQL

```text
AUTH SERVICE
└── auth


USER SERVICE
├── user-main
├── user-history
└── user-address


PAYMENT SERVICE
└── payment


NOTIFICATION SERVICE
└── notification


ORDER SERVICE
└── order


DELIVERY SERVICE
└── delivery


INVENTORY SERVICE
└── inventory
```

## MongoDB

```text
DELIVERY SERVICE
└── delivery-location
```

That's it.

You don't need another database or another service-specific schema for your current design.

---

# 10. Complete relationship

```text
                         USER
                          │
                          │ user_id
                          ▼
                         ORDER
                    ┌─────┴─────┐
                    │           │
                    ▼           ▼
                PAYMENT      ADDRESS
                    │
                    │
                    ▼
                INVENTORY
                    │
                    │ inventory_id
                    ▼
                 DELIVERY
                    │
             ┌──────┴───────┐
             │              │
             ▼              ▼
         MEDIATER        LOCATION
                            │
                            ▼
                         MongoDB
                            │
                            ▼
                         LIVE MAP
```

---

# 11. Your Chennai → Visakhapatnam example

Suppose:

```text
ORDER
id = 10001
```

Customer creates:

```text
Chennai
     ↓
Visakhapatnam
```

### Order

```text
order
--------------------------------
id = 10001
user_id = 501
sender_address_id = 10
recieved_address_id = 20
payment_id = 9001
status = CONFIRMED
```

### Inventory

Admin groups the shipment:

```text
inventory
--------------------------------
id = 7001
location = Chennai
orders = [10001]
mediater_id = 300
is_final_stop = false
```

### Delivery

```text
delivery
--------------------------------
id = 8001
mediater_id = 300
inventory_id = 7001
status = STARTED
location = Chennai
```

Mediator starts driving.

His phone sends:

```text
GPS #1
Chennai
```

then:

```text
GPS #2
Near Guntur
```

then:

```text
GPS #3
Vijayawada
```

then:

```text
GPS #4
Kakinada
```

then:

```text
GPS #5
Visakhapatnam
```

The **exact GPS coordinates** go into MongoDB.

The **city/hub status** goes into MySQL.

---

# 12. Final data responsibility

This is the rule I recommend you follow throughout development:

| DataOwner             |                                |
| --------------------- | ------------------------------ |
| Login                 | Auth                           |
| OTP                   | Auth                           |
| User profile          | User                           |
| User addresses        | User                           |
| User history          | User                           |
| Orders                | Order                          |
| Payments              | Payment                        |
| Notifications         | Notification                   |
| Inventory batches     | Inventory                      |
| Mediator assignment   | Delivery                       |
| Delivery status       | Delivery                       |
| Current city/hub      | Delivery                       |
| Exact GPS coordinates | Delivery → MongoDB             |
| Live map              | Delivery → MongoDB + WebSocket |

So your architecture is:

```text
                 ┌─────────────────────────────┐
                 │        MICROSERVICES        │
                 └─────────────────────────────┘

 AUTH ────────────────┐
 USER ────────────────┤
 ORDER ───────────────┤
 PAYMENT ─────────────┤
 NOTIFICATION ────────┤
 INVENTORY ───────────┤
 DELIVERY ────────────┤
                      │
                      ▼
                    MySQL
                      
 DELIVERY
    │
    │ live GPS
    ▼
 MongoDB
    │
    │ WebSocket
    ▼
 USER APP
    │
    ▼
 LIVE MAP
```

**This is the final schema I would recommend for your V1.** It stays faithful to your original service design while fixing the main modeling problem: **MySQL handles the stable business state, and MongoDB handles the continuously changing GPS state.**