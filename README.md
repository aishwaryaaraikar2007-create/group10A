# group10A
Let's build this as a **simple, lightweight, full-stack student project**. We'll plan it step by step before writing any code.

The project idea is good because it demonstrates frontend development, backend development, file-based data storage, authentication, CRUD operations, and multiple-user functionality.

# **Project: Digital Public Library and Book Exchange System**

[BookBase - Digital Book Library Dashboard | Web design books, Ui design website, Web design](https://images.openai.com/static-rsc-4/fTYGeUSarFTC1GUq5nbF-Ev33C2921ybjAxn258wDjszA5FZq5FABTXdR6Mfd_A5X07jbTFwWwRWWLw0G5608ofgXI5Q3u-8k5a5RBKdd02qQGv4fDv8_eBbzw8b0Z5RsQWyXaSCwelLdVyOkTonpKatM17WILnWkoQydYM2q_A?purpose=inline)

[BookSwap: Book Exchange Platform | Devpost](https://images.openai.com/static-rsc-4/QvkuO7BTYOkAHpfVOvdTx1tnadX-XbQTKuOTvnhna0brd07tRibyoQ3B7RVHFkXCUXQOUJAaV67SipjK03l7d9PS_-uMRe2xYQN-0PGkpccN0KPf8yolvq-uByJCkO2KE7SxiZyTmKYNUOPsPp4SblBafgCHd1Nx5a8z87Ixqd8?purpose=inline)

[Library Web designs, themes, templates and downloadable graphic elements on Dribbble](https://images.openai.com/static-rsc-4/t1woL3baLrea1AALMSGxynXJ2WY2zH-t7B0Y_Tvg787xuiEv1d6ssfj1GqUSziR9TTHunla3LscYHoutoWES9J1CLE_kD-K8HZ5kV5l25GG9jPxYrMbO8Vk2906SHgY2ZvF6jniYx1Bod_xgDsol31_wWAUoT3E4nqk-rZAfMdI?purpose=inline)

15

## **1. First, understand what we are building**

Our application will allow multiple users to register, log in, explore books, borrow books, and exchange books with other users.

Imagine a small digital library where students can share books instead of purchasing every book themselves.

### **Main functionalities**

| Feature           | What it does                               |
| ----------------- | ------------------------------------------ |
| User registration | New users create accounts                  |
| User login        | Existing users log in                      |
| Dashboard         | Displays library information               |
| Browse books      | Users explore available books              |
| Search books      | Search by title, author or category        |
| Add books         | Users can add books they own               |
| Borrow books      | Users can request available books          |
| Book exchange     | Users can offer their books for exchange   |
| My Books          | Displays books added by the logged-in user |
| My Requests       | Displays borrowing and exchange requests   |
| Logout            | Ends the user's session                    |

## **2. Decide our technology stack**

We will use the technologies you mentioned.

[Advanced Interface Libraries and Components](https://images.openai.com/static-rsc-4/vQgUdWIdGB7rApC5sT8NBKsNqro9sekdMk89UqlMXfn8czh4JtccKCqZIs3bboK__Ocyfg3iWISpsn17vSVEVOZhGAynBWlveXoktIms6txvg2Y-4VXgVjsfQ_ntqq1LJcc_wpuUKz18V57_NIL9mQ61nM3DRZEeh-TcnawQOlM?purpose=inline)

**Frontend**

HTML + CSS + JavaScript

Pages, styling, buttons, forms and user interactions.

[Dasturlash Node.js kursi «Najot Ta'lim»](https://images.openai.com/static-rsc-4/ZSU2HmoZFSUhoRc4xBN3T1KtOWaF4qnInzSk_UItDnz8fTeO01K68bdougQy5uZ5LcL2D6tnTAIYfVo0oKR_kC1VByiJEpQyF3syxXigrdQ7Q0HlGgb795OCdbXmRRIoH--WQYA-lUI2icOUTRusf1RyHkTAeDi5kCY23yYNlE8?purpose=inline)

**Backend**

Node.js + Express.js

Handles login, registration, book operations and requests.

**Database**

JSON files

Stores users, books, borrowing requests and exchanges.

[「Visual Studio Code」にコマンドのあいまい検索、プロファイルアイコンも変更可能に - 窓の杜](https://images.openai.com/static-rsc-4/u_KCdkib2rjuULnNwgl_A0AlVTInpOs1nwJduJWod_rLYMi4xGGSoxEqaQWebSEzCdT_9wKvqHYI-4g4okgHuyEzbUJxBWVYDDBUL3yKB4ppzu9KVBUDm1KrjeXkvu9s9IjVhIqbnii8yRQaWhxZl1k3UuOuOziClDQQwSOlUKg?purpose=inline)

**Development environment**

VS Code + localhost

Develop and test the application on your laptop.

**Why JSON database?**

For this beginner project, we can store data in separate JSON files rather than installing MySQL or MongoDB.

For example:

- users.json
- books.json
- borrowRequests.json
- exchangeRequests.json

Node.js will read and update these files.

One limitation: JSON files are suitable for a small local demonstration, but not ideal for many users writing data simultaneously. We'll keep the application lightweight and handle file updates carefully.

## **3. Understand the two types of users**

We can initially have two user roles.

**1. Normal User**

Student or registered library member

- Register and log in.
- Browse available books.
- Add their own books.
- Request to borrow books.
- Offer books for exchange.
- Accept or reject requests for their books.

  **2. Admin**

  Person managing the library
- View registered users.
- Add or remove books.
- View all book requests.
- Manage the library catalog.

For the first version, we should focus on the normal user functionality. Admin functionality can be added afterward.

## **4. Plan the website pages**

Let's decide what pages we need before starting development.

**Page 1: Welcome / Home page**

[Hero Section Website - Library Web Design Exploration by Nindya Seftiana on Dribbble](https://images.openai.com/static-rsc-4/jgk9-cg7WocrhLE9s9lUlUnJTl8i1md8n1nkf7PeH3fXC5mUhwwlp9pBAmhJOsqJZcvLz7iCBIkKGpdpzYta3N-VxlRYhxWZdeCYp9rM-h1YS5cETx1r2n013RHjo0yWL2N3eYlwFdOHWVw4H23FG03KMJFt9e3we8O1RtdeBl4?purpose=inline)

[dribbble.com](https://dribbble.com/shots/23176126-Hero-Section-Website-Library-Web-Design-Exploration?utm_source=chatgpt.com)

- Project introduction.
- Browse books button.
- Login and Register buttons.

**Page 2: Registration and Login**

[Registration form and login form](https://images.openai.com/static-rsc-4/dkUgpmG8uoizi3n-REmdXworqEe7fmZl1plihmYWyZ2S3iutBjdxtPh4fuiAL4FuzUOv0WBKV-5PxrhR4snvFl-CTLinyeetXgQdvlnLELzp4OYi-X0R0tNpLha4jkx6lobQsiQsGFOzVa2unvzS4gX6QnZKxXCLeStM94vk0wsiaEGTdR2K59s85Iri5Wog?purpose=inline)

- Name, email and password.
- Login for existing users.
- Different users should have separate accounts.

**Page 3: User Dashboard**

[Booker Library Dashboard :: Behance](https://images.openai.com/static-rsc-4/2_bxZnRmHxv3NVMOmHnfpklFuO_6DGQZ8EEoAnmT8Zzwx4-H1i5J1Npem6x_BsRuXQby1idEZPvgw1p7GFQD_jpyudZrcml4rTI_bDokklcKOdVoFEkbctEKXLUFTwjVfVDEqRPqh_D_7lFGtVJyNBM9A7fH6O4Y5a0x-9B5j1A?purpose=inline)

[behance.net](https://www.behance.net/gallery/163639397/Booker-Library-Dashboard?utm_source=chatgpt.com)

- Total available books.
- Books added by the user.
- Borrowing requests.
- Exchange requests.

**Page 4: Book Catalogue**

[Add Search to Web Sites (.NET Tutorial) - Azure AI Search | Microsoft Learn](https://images.openai.com/static-rsc-4/a5V9JtzrA2vLa8_EeGun1f8bbsquA7f0c5FAscC-V7WscmJ9jupgWzK-Brmfgu31rnQsMY2DJ7f8TrvB_h89zWTArgRXUaafIafap7aCqPOiY3Y-6li4gTmaB6q4kFHVSDObo7P1_7QV0rgBzfpStLY4Fntilfe-y5fz3gayU1g?purpose=inline)

[learn.microsoft.com](https://learn.microsoft.com/en-us/azure/search/tutorial-csharp-overview?utm_source=chatgpt.com)

- Book cards.
- Search and category filters.
- View book details.
- Borrow or exchange options.

**Page 5: Add a Book**

- Book title.
- Author.
- Category.
- Description.
- Book image URL (optional).
- Availability status.

**Page 6: My Activity**

- My added books.
- Borrowing requests.
- Exchange requests.
- Request status: Pending, Accepted or Rejected.

These are the planned pages, not separate applications. We can connect them through a common navigation bar.

## **5. How will multiple users work?**

This is one of the most important parts of our project.

Consider three registered users:

| User | Activity                        |
| ---- | ------------------------------- |
| A    | Adds a Java programming book    |
| B    | Requests to borrow A's book     |
| C    | Browses the same book catalogue |

The application should behave like this:

1. User A registers and logs in.
2. User A adds a Java book.
3. The book is saved in books.json.
4. User B logs in using a different account.
5. User B can see the Java book added by A.
6. User B sends a borrowing request.
7. User A can see that request in their account.
8. User A accepts or rejects it.

**Important:** Each user must see their own account information and requests. They should not be able to access another user's private information.

We will use password hashing and session-based authentication rather than storing plain-text passwords.

## **6. Understand the application architecture**

This is how our frontend, backend and JSON files will communicate.

**Frontend**

HTML + CSS + JavaScript

Login, dashboard, catalogue, forms

**Backend**

Node.js + Express.js

Authentication, APIs, business logic

**JSON Data Storage**

users.json | books.json

borrowRequests.json | exchangeRequests.json

Everything will run locally.

Example:

`http://localhost:3000`

No hosting or paid database is required.

## **7. Development roadmap**

We should not build everything at once. Let's divide the project into manageable stages.

1. **Phase 1 – Project setup**
   - Create project folder.
   - Set up Node.js and Express.
   - Create frontend and backend folders.
   - Start the localhost server.
2. **Phase 2 – Frontend design**
   - Home page.
   - Registration page.
   - Login page.
   - Dashboard.
   - Book catalogue.
3. **Phase 3 – JSON data storage**
   - Create JSON files.
   - Define the user data structure.
   - Define the book data structure.
   - Connect Node.js with JSON files.
4. **Phase 4 – Multiple-user authentication**
   - Registration.
   - Password hashing.
   - Login validation.
   - User sessions.
   - Logout.
5. **Phase 5 – Library functionality**
   - Add books.
   - View books.
   - Search books.
   - Edit and delete own books.
6. **Phase 6 – Borrowing and exchange**
   - Send borrowing requests.
   - Send exchange requests.
   - Accept or reject requests.
   - Track request status.
7. **Phase 7 – Testing**
   - Test with three different user accounts.
   - Check whether data is saved.
   - Check whether requests reach the correct user.
   - Test logout and login again.

## **8. Suggested project folder structure**

This is the structure we can gradually create:

```
Digital-Library/
│
├── public/
│   ├── css/
│   │   └── style.css
│   │
│   ├── js/
│   │   ├── main.js
│   │   ├── login.js
│   │   └── books.js
│   │
│   └── images/
│
├── pages/
│   ├── index.html
│   ├── login.html
│   ├── register.html
│   ├── dashboard.html
│   ├── catalogue.html
│   └── my-activity.html
│
├── data/
│   ├── users.json
│   ├── books.json
│   ├── borrowRequests.json
│   └── exchangeRequests.json
│
├── server/
│   ├── routes/
│   └── controllers/
│
├── server.js
└── package.json
```

We can keep the backend simple and avoid unnecessary frameworks.

# **9. Let's finalize the project scope before coding**

I recommend keeping the first version small. We can add advanced features after the basic application works.

Here are three decisions I want to finalize with you.

**1. How should the book exchange work?**

Only borrowing and returning books

Only exchanging books between users

Both borrowing and exchanging books

**2. Should we include an admin panel?**

Yes, from the beginning

Add it after the user features work

No admin, only normal users

**3. What design do you prefer?**

Modern professional library website

Simple and minimal student project

Creative book-themed design

Confirm project choices

**My recommendation:** Build both borrowing and exchanging, add admin later, and use a modern but simple design.

We'll develop this one phase at a time. I'll explain what we're building, why we're building it, and how the frontend and backend communicate before we start writing the actual code.
