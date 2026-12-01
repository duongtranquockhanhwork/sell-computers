===============================================================================

                                T E C H H A V E N

          An e-commerce system for computers and computer components,
          built as a set of Node.js services behind a load balancer

        Web Programming with Node.js (502070)  |  Final Project

===============================================================================

TEAM
----
  No.  Full name                Student ID   GitHub
  ---  -----------------------  ----------   ------------------------------
  1    Nguyễn Thanh Tùng        523H0192     https://github.com/weamon17
  2    Dương Trần Quốc Khánh    523H0040     https://github.com/duongtranquockhanhwork
  3    Nguyễn Nam Phong         523H0168     https://github.com/namphong10

  Repository    https://github.com/duongtranquockhanhwork/sell-computers
  Contributors  https://github.com/duongtranquockhanhwork/sell-computers/graphs/contributors


SUBMISSION CONTENTS
-------------------
  source/       Source code of all services and docker-compose.yml
  demo.mp4      Demonstration video of every implemented feature
  git/          GitHub Insights screenshots (evidence of teamwork)
  Bonus/        Description of and evidence for the bonus features
  Readme.txt    This document
  Rubrik.docx   Self-assessment against the grading rubric


CONTENTS
--------
   1. Project overview
   2. Technology stack
   3. System architecture
   4. Main processing flows
   5. Data model
   6. Requirement coverage
   7. Installation and start-up
   8. Accounts and test data
   9. Configuration (.env)
  10. Feature walkthrough
  11. Horizontal scaling
  12. Testing and CI/CD
  13. Bonus features
  14. Stopping and resetting
  15. Troubleshooting


===============================================================================
 1. PROJECT OVERVIEW
===============================================================================

  TechHaven is an online store that sells only computers and computer
  components: laptops, desktop PCs, monitors, processors, graphics cards,
  memory, storage, motherboards and power supplies.

  The system supports two roles. Customers browse the catalogue, compare
  products, place orders with or without an account, track their orders,
  earn and spend loyalty points, and write reviews. A single administrator
  manages products, inventory, orders, users and discount codes, and
  analyses sales on two dashboards.

  The design goals were:
    - correctness of prices, stock and discounts under concurrent orders;
    - a stateless application tier that can be replicated behind a load
      balancer (horizontal scaling);
    - loose coupling between services through a message broker;
    - a single-command deployment with Docker Compose.


===============================================================================
 2. TECHNOLOGY STACK
===============================================================================

  Layer              Technology
  -----------------  ----------------------------------------------------------
  Front-end          React 18 single-page application, Vite, Bootstrap 5,
                     Chart.js, Socket.IO client, GSAP 3 (interface motion)
  Application        Node.js 22, Express 5 (REST API)
  Real-time          Socket.IO 4 relay fed by Redis publish/subscribe
  Messaging          RabbitMQ 3.13 (topic exchange and durable work queues)
  Database           PostgreSQL 16 (relational data and uploaded images)
  Cache / state      Redis 7 (pub/sub channel and rate-limit counters)
  Search             ElasticSearch 8.15
  AI                 Google Gemini API (chat replies), AFINN-based lexicon
                     with a Vietnamese phrase list (sentiment analysis)
  Gateway            Nginx 1.27 (reverse proxy and load balancer)
  E-mail             Nodemailer over SMTP; Mailpit as the local SMTP server
  Deployment         Docker, Docker Compose; GitHub Actions for CI/CD


===============================================================================
 3. SYSTEM ARCHITECTURE
===============================================================================

  The system consists of 15 containers. All HTTP and WebSocket traffic enters
  through the gateway; the other services are reachable only on the internal
  Docker networks.

                                 Browser
                                    |
                                    v
                    +-------------------------------+
                    |   gateway (Nginx, port 8080)  |
                    +-------------------------------+
                      |          |          |           |
                      | /        | /api/*   | /socket.io| /api/assistant/*
                      v          v          v           v
                 frontend      api x3     realtime x2   assistant
                 (React)      (Express)   (Socket.IO)   (Gemini, sentiment)
                                 |  \         ^              ^
                                 |   \        | Redis        |
                                 |    \       | pub/sub      |
                                 v     v      |              |
                           PostgreSQL  Redis -+              |
                                 |                           |
                                 v                           |
                            RabbitMQ  ----------------------+
                              |    \
                              v     v
                           mailer   search ---> ElasticSearch
                              |
                              v
                           Mailpit (SMTP)

  Service responsibilities

  Service        Replicas  Responsibility
  -------------  --------  ----------------------------------------------------
  gateway        1         Single public entry point; round-robin load balancing
                           over the api and realtime replicas; WebSocket
                           upgrade; retries on a failed upstream
  frontend       1         Serves the compiled React application
  api            3         Business logic: catalogue, cart pricing, checkout,
                           accounts, reviews, administration, dashboards
  realtime       2         Holds WebSocket connections and forwards events
                           published by the API on a Redis channel
  mailer         1         Consumes the e-mail queue and sends messages over
                           SMTP, with up to three attempts per message
  search         1         Maintains the ElasticSearch index from product
                           events and answers search and suggestion queries
  assistant      1         Chat endpoint (product recommendations) and the
                           sentiment-analysis worker for comments
  postgres, redis, rabbitmq, elasticsearch, mailpit
                           Infrastructure services

  The API keeps no state in process memory. Sessions are signed JWTs in an
  httpOnly cookie, the shopping cart is held in the browser, uploaded images
  are stored in PostgreSQL, and rate-limit counters are stored in Redis.
  Consequently any replica can serve any request and no sticky sessions are
  required.


===============================================================================
 4. MAIN PROCESSING FLOWS
===============================================================================

  4.1 Checkout
    1. The browser sends the cart lines, shipping data, payment method, an
       optional discount code and the number of loyalty points to spend.
    2. Inside one database transaction the API locks the affected variant
       rows and the discount-code row (SELECT ... FOR UPDATE), re-reads the
       current prices and stock, and recomputes the totals on the server.
    3. The order, its lines and the first status-history entry are written;
       stock, sold counts, code usage and the loyalty balance are updated.
    4. A guest who has no account receives one automatically; the e-mail
       contains a one-time link for choosing a password.
    5. After commit, a confirmation e-mail is placed on the "email.send"
       queue. The HTTP response does not wait for the SMTP server.

  4.2 Pricing rules (services/api/src/lib/pricing.js)
    subtotal       = sum of unit price x quantity
    discount       = percentage or fixed amount, capped at the subtotal
    VAT            = 10 % of (subtotal - discount)
    shipping fee   = 30,000 VND, free from a subtotal of 5,000,000 VND
    points used    = at most the balance and at most the amount payable
                     (1 point = 1,000 VND)
    total          = subtotal - discount + VAT + shipping - points value
    points earned  = 10 % of the total, expressed in points

  4.3 Order life cycle
    pending -> confirmed -> shipping -> delivered
    pending or confirmed -> cancelled
    Every transition is stored with a timestamp; customers see the history
    in reverse chronological order. Cancelling an order returns the stock,
    reverses the loyalty movement and frees the discount-code use.

  4.4 Asynchronous communication (RabbitMQ and Redis)
    email.send queue        API -> mailer -> SMTP
    product.upserted        API -> search service -> ElasticSearch index
    catalog.resync          search service requests a full snapshot when
                            its index is empty; one API replica answers
    comment.created         API -> assistant (sentiment analysis)
    comment.sentiment       assistant -> API -> database
    Redis channel           API -> realtime replicas -> browsers
                            (new comments, rating updates, order status)

  4.5 Search
    Keyword queries are executed by ElasticSearch with field boosting and
    fuzzy matching on names and brands, so that misspellings such as
    "samsng" still match. If the search service is unavailable, the API
    falls back to a PostgreSQL ILIKE query.

  4.6 Shopping assistant
    The assistant extracts the budget, product category, intended use,
    brand and policy topic from a Vietnamese or English question, queries
    the live catalogue through the API and passes only those products to
    the Gemini model. The model may therefore recommend only products that
    the store actually sells. Without an API key, or when the model does not
    answer within 25 seconds, a rule-based reply built from the same
    products is returned.


===============================================================================
 5. DATA MODEL
===============================================================================

  Table                  Purpose
  ---------------------  ------------------------------------------------------
  users                  Customers and the single administrator (enforced by
                         a partial unique index); loyalty balance, ban flag
  addresses              Several delivery addresses per user, one default
  password_tokens        Hashed one-time tokens for setting or resetting a
                         password (valid 72 hours and 1 hour respectively)
  categories             Nine product categories
  products               Product data, specifications (JSONB), tags, and
                         denormalised price, rating and sales figures
  variants               Variants with their own price, cost and stock
  product_images, media  Image URLs per product and the image binaries
  comments, ratings      Reviews from any visitor; one star rating per
                         signed-in user and product
  discount_codes         Five-character codes with a usage limit of 1 to 10
  orders, order_items    Orders with a copy of each line's name and price
  order_status_history   Every status change with its timestamp
  wishlists              Wish lists of signed-in customers

  Business constraints are also enforced in the schema, for example
  CHECK (code ~ '^[A-Z0-9]{5}$'), CHECK (usage_limit BETWEEN 1 AND 10),
  CHECK (stock >= 0) and CHECK (used_count <= usage_limit).


===============================================================================
 6. REQUIREMENT COVERAGE
===============================================================================

  Requirement                          Implementation
  -----------------------------------  ----------------------------------------
  Landing page                         New Products, Best Sellers, On sale and
                                       five category sections, each paginated
  Purchase without an account          Guest checkout; the account is created
                                       automatically and linked to the order
  Registration                         E-mail, full name and shipping address
                                       only; the password is set via e-mail
  Social login                         Google OAuth 2.0 (authorization code
                                       flow with a signed state parameter)
  Profile                              Personal data, password change and
                                       recovery, several delivery addresses
  Product catalogue                    Grid and list views, categories, tags,
                                       pagination with visible page numbers
  Product details                      Brand, variants with independent stock,
                                       at least five lines of description and
                                       three images, comments and star ratings
  Sorting                              Name A-Z and Z-A, price ascending and
                                       descending, newest, best selling,
                                       rating, discount
  Filtering                            Brand, minimum and maximum price,
                                       rating, category, tag, stock, sale
  Reviews in real time                 WebSocket (Socket.IO) updates without
                                       reloading the page
  Cart                                 Quantities, VAT, shipping and totals are
                                       recalculated without reloading
  Checkout                             Three steps: shipping, payment, review
  Discount codes                       Five characters, usage limit up to 10,
                                       no expiry; effect shown before payment
  Order confirmation                   Success page and confirmation e-mail
  Order tracking and history           Status history, newest first
  Loyalty programme                    10 % of each order, usable immediately
  Simple dashboard                     Users, new users, orders, revenue,
                                       best-selling products (charts)
  Advanced dashboard                   Yearly (default), quarterly, monthly,
                                       weekly or custom range; orders,
                                       revenue, profit, products and product
                                       types sold, comparison charts
  Product, user, order and discount    Implemented in the administration area;
  management                           order list with 20 items per page and
                                       time-range filters
  Horizontal scaling                   Stateless API, 3 replicas, Nginx load
                                       balancing (see section 11)
  Deployment                           Docker Compose, single command


===============================================================================
 7. INSTALLATION AND START-UP
===============================================================================

  Requirements
    - Docker Desktop (Windows, macOS) or Docker Engine with the Compose
      plugin (Linux). Node.js is not required on the host.
    - About 4 GB of free memory (ElasticSearch uses a 512 MB heap) and
      3 GB of free disk space.
    - Free ports 8080 (website), 8025 (e-mail inbox) and 15672 (RabbitMQ).
    - Internet access on the first start, to download the base images.

  Start
    Open a terminal in the source folder (the one containing
    docker-compose.yml) and run:

        docker compose up -d

    The first start builds 7 images and downloads the infrastructure images;
    this takes about 3 to 6 minutes. On the first start the API creates the
    schema and loads the demonstration data (section 8).

    The system is ready when "docker compose ps" lists 15 containers and the
    three api containers are reported as "healthy".

  Addresses
    http://localhost:8080          Store
    http://localhost:8080/admin    Administration area
    http://localhost:8025          Mailpit inbox (all e-mails sent by the store)
    http://localhost:15672         RabbitMQ management (techhaven / techhaven)


===============================================================================
 8. ACCOUNTS AND TEST DATA
===============================================================================

  Accounts
    Administrator   admin@techhaven.local      Admin@123
    Customer        customer@techhaven.local   Customer@123
                    (two addresses, order history, 2,500 loyalty points)

  Demonstration data
    9 categories, 172 products with 379 variants and three to four product
    photographs each (stored in PostgreSQL, so no internet access is needed
    at run time), 19 to 20 products per category, 160 customers and about
    1,000 orders between January 2024 and today, with comments and ratings.

  Discount codes with remaining uses
    NEW26 (8 %), SV100 (100,000 VND), GAME7 (7 %), TECH1 (200,000 VND),
    VIP10 (10 %), WELC5 (5 %)

  Simulated card payment
    4242 4242 4242 4242   any future expiry date, any CVC     approved
    4000 0000 0000 0002                                        declined


===============================================================================
 9. CONFIGURATION (.env)
===============================================================================

  The submitted source folder contains a .env file next to
  docker-compose.yml with the Google sign-in and Gemini keys, so every
  feature is available after "docker compose up -d". The file is excluded
  from the Git repository. A template is provided in .env.example.

  Variable                  Effect
  ------------------------  ---------------------------------------------------
  GOOGLE_CLIENT_ID,         Enable "Continue with Google". Without them the
  GOOGLE_CLIENT_SECRET      button is shown as not configured.
  GEMINI_API_KEY,           Enable model-generated chat replies (default model
  GEMINI_MODEL              gemini-3.5-flash-lite). Without a key the
                            assistant uses rule-based replies.
  SMTP_HOST, SMTP_PORT,     Send real e-mail (for example through Gmail with an
  SMTP_USER, SMTP_PASS      App Password). By default all e-mail is delivered
                            to the Mailpit inbox.
  WEB_PORT, PUBLIC_URL      Public port and base URL used in e-mail links and
                            the OAuth redirect.

  Google sign-in
    The OAuth client is registered with the redirect URI
        http://localhost:8080/api/auth/google/callback
    The OAuth application is in Google's "Testing" publishing status, in
    which only registered test users (the team members) may sign in. To
    test with another account, please send us the Google e-mail address so
    that it can be added; the sign-in is also shown in demo.mp4.

  Changes to .env take effect after running "docker compose up -d" again.
  "docker compose logs assistant" reports whether the Gemini model is used.


===============================================================================
10. FEATURE WALKTHROUGH
===============================================================================

  Visitor (no account)
    - Home page: deal of the day, category tiles, New Products, Best Sellers,
      On sale, five category sections with brand tabs.
    - Catalogue: open "All products" or a category; switch between grid and
      list views; apply sorting and filters; change pages.
    - Search: type in the search box; suggestions appear while typing and
      misspelled queries still return results.
    - Product page: select a variant (price and stock change), open the
      image viewer, add the product to the cart, compare or wish list it.
      Open the same product in two windows and post a comment in one of
      them: it appears in the other window without reloading and receives a
      sentiment label shortly afterwards.
    - Cart: change quantities and apply a discount code; totals, VAT and
      shipping are recalculated immediately.
    - Checkout as a guest in three steps; the confirmation and the
      set-password e-mail appear in the Mailpit inbox.
    - Order tracking without an account: "Track an order" in the top bar,
      using the order number and e-mail address.
    - Shopping assistant: chat button at the bottom right, for example
      "Tu van laptop gaming duoi 30 trieu" or "Phi giao hang bao nhieu?".

  Customer (customer@techhaven.local)
    - Profile: edit personal data, change the password, manage addresses.
    - Checkout: the default address is pre-selected and can be changed;
      loyalty points can be spent.
    - My orders: order history, order details and status history.
    - Password recovery: "Forgot password?" on the sign-in page.

  Administrator (admin@techhaven.local, http://localhost:8080/admin)
    - Dashboard: overview figures and charts; advanced analytics by year,
      quarter, month, week or a custom date range.
    - Products: variants with price, original price, cost and stock;
      1 to 10 images per product; categories.
    - Orders: list with 20 orders per page and time-range filters; order
      details and status changes.
    - Users: view, edit and ban customer accounts.
    - Discount codes: list with usage and the orders that used each code;
      creation of new codes.


===============================================================================
11. HORIZONTAL SCALING
===============================================================================

  Nginx distributes requests over three API replicas and two realtime
  replicas in round-robin order. It resolves the service names through
  Docker's internal DNS with a short TTL, so additional replicas join the
  pool without a configuration change:

      docker compose up -d --scale api=5

  Each API response contains an "X-Instance" header with the identifier of
  the replica that served it. The script below sends N requests through the
  gateway and counts the responses per replica (requires Node.js):

      node tests/scale-demo.mjs 100

  If a replica stops, Nginx retries the request on another replica; the
  application remains available while the stopped replica restarts.
  Measurements are documented in the Bonus folder.


===============================================================================
12. TESTING AND CI/CD
===============================================================================

  Unit tests (27 tests, Node.js 22 or later):

      cd services/api       && npm ci && npm test    (pricing, validation, images)
      cd services/mailer    && npm ci && npm test    (e-mail templates)
      cd services/assistant && npm ci && npm test    (intent parsing, sentiment,
                                                      prompt construction)

  End-to-end test (66 checks) against the running system, covering the
  catalogue, accounts, checkout, discount codes, loyalty points, order
  processing, administration, search, reviews with sentiment analysis,
  the assistant and e-mail delivery:

      node tests/e2e-api.mjs http://localhost:8080

  The end-to-end test creates orders and discount codes. To return to the
  original demonstration data afterwards, reset the system (section 14).

  The GitHub Actions workflow (.github/workflows/ci.yml) runs on every push
  to the main branch and on every pull request:
    1. unit tests and the production build of the front-end;
    2. a complete Docker Compose deployment and the end-to-end test;
    3. on the main branch only, after both stages succeed, publication of the
       seven service images to GitHub Container Registry
       (ghcr.io/<owner>/techhaven-<service>, tags "latest" and commit SHA).


===============================================================================
13. BONUS FEATURES
===============================================================================

  [x] CI/CD pipeline with GitHub Actions: tests, end-to-end deployment test
      and image delivery to GitHub Container Registry.
  [x] Microservice architecture: api, realtime, mailer, search and assistant
      services in addition to the front-end and the databases, with
      asynchronous communication through RabbitMQ and Redis.
  [x] AI features: a shopping assistant that recommends products from the
      live catalogue (Google Gemini), and sentiment analysis of comments.
  [x] ElasticSearch for product search, with typo tolerance and suggestions.

  Evidence for each item is provided in the Bonus folder.


===============================================================================
14. STOPPING AND RESETTING
===============================================================================

  Stop the system:                    docker compose down
  Delete all data and reload the
  demonstration data:                 docker compose down -v
                                      docker compose up -d


===============================================================================
15. TROUBLESHOOTING
===============================================================================

  Symptom                              Remedy
  -----------------------------------  ----------------------------------------
  Port 8080 already in use             Set WEB_PORT and PUBLIC_URL in .env
                                       (for example 8081) and add the matching
                                       redirect URI for Google sign-in
  Port 8025 or 15672 already in use    Change the published port of mailpit or
                                       rabbitmq in docker-compose.yml
  No products right after start-up     Wait until the api containers are
                                       "healthy", then reload the page
  elasticsearch exits on Linux         sudo sysctl -w vm.max_map_count=262144
  Chat replies are rule-based          Check GEMINI_API_KEY; the free quota may
                                       be exhausted (resets daily)
