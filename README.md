
# Roast & Recover

**Ritual objects for intentional living — a full-stack e-commerce store for coffee, tea, and mindful morning rituals.**

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript)
![Sanity](https://img.shields.io/badge/Sanity-v3-F03E2F?logo=sanity)
![Stripe](https://img.shields.io/badge/Stripe-Checkout-008CDD?logo=stripe)
![Clerk](https://img.shields.io/badge/Clerk-Auth-6C47FF?logo=clerk)
![Groq](https://img.shields.io/badge/Groq-AI-F55036)
![Vercel](https://img.shields.io/badge/Vercel-Deployed-000?logo=vercel)

---

## What It Does

Roast & Recover is a full-stack e-commerce platform designed around intentional living and mindful morning rituals.

Customers can:

- Browse products by category, material, color, and price.
- Add products to their cart with real-time stock validation.
- Complete purchases through Stripe Checkout.
- Pay using supported methods, including cards, Apple Pay, and Klarna.
- Access their account and track order history.
- Interact with an AI shopping assistant to discover products and check order statuses using natural language.

Administrators can:

- Manage product inventory.
- Process orders and update their statuses.
- Monitor stock levels through low-stock alerts.
- Access an AI-powered insights dashboard.

## Problem It Solves

Small ritual-object brands often rely on generic e-commerce storefronts that fail to communicate the identity and experience behind their products.

Roast & Recover addresses this by combining a thoughtfully designed shopping experience with AI-powered customer assistance.

Customers can ask questions such as:

> Do you have a travel brew kit under £80?

The AI assistant uses tool calling to search products and retrieve order information from the same Sanity data source used by the storefront. This keeps product discovery and customer support connected to the platform's underlying content and inventory data.

## Screenshots

Replace the following image with an actual storefront screenshot.

![Roast & Recover Storefront](./public/RoastandrecovercardOne.png)

_Add additional screenshots of the storefront, product pages, admin dashboard, and AI shopping assistant here._

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack) |
| Language | TypeScript |
| Content Management | Sanity v3, GROQ |
| Authentication | Clerk |
| Payments | Stripe Checkout, Stripe Webhooks |
| AI Integration | Groq (`openai/gpt-oss-120b`) |
| AI Communication | OpenAI-compatible SDK, Tool Calling |
| Styling | Tailwind CSS, shadcn/ui |
| State Management | Zustand |
| Deployment | Vercel |

---

## Getting Started

### Prerequisites

Make sure you have the following installed:

- Node.js
- npm
- Stripe CLI
- A Sanity project
- Clerk application credentials
- Groq API key

### Installation

Clone the repository:

```bash
git clone https://github.com/Vivelune/roastandrecover.git
```

Navigate into the project:

```bash
cd roastandrecover
```

Install dependencies:

```bash
npm install
```

Create your environment file:

```bash
cp .env.example .env.local
```

Configure the required environment variables.

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Environment Variables

Create a `.env.local` file in the project root and configure the following variables:

```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=

NEXT_PUBLIC_SANITY_PROJECT_ID=
NEXT_PUBLIC_SANITY_DATASET=
SANITY_API_WRITE_TOKEN=

STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=

NEXT_PUBLIC_BASE_URL=http://localhost:3000

GROQ_API_KEY=
```

Make sure all credentials are configured correctly before running the application.

**Important:** Never commit `.env.local` or expose secret API keys in your repository.

---

## Stripe Webhook Configuration

Orders are created through Stripe webhooks rather than directly from the checkout success page.

For local development, start the Stripe CLI listener:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook --events checkout.session.completed
```

Copy the generated `whsec_...` signing secret into your `.env.local` file:

```env
STRIPE_WEBHOOK_SECRET=whsec_your_secret_here
```

Restart the development server after updating the environment variable.

The webhook route should be located at:

```text
app/api/stripe/webhook/route.ts
```

---

## Sanity Studio

The project uses Sanity as its content management system.

Sanity Studio is available through the application at:

```text
/studio
```

Alternatively, navigate to the Sanity directory and run:

```bash
sanity dev
```

The application uses GROQ queries to retrieve content and a dedicated write client for server-side operations.

---

## Technical Challenges & Solutions

Building Roast & Recover involved solving several integration challenges across AI tool calling, payment processing, TypeScript, and Sanity.

### 1. Handling Groq Tool-Calling Errors

The AI shopping assistant initially encountered multiple HTTP 400 errors when communicating with Groq.

Three separate issues required investigation and fixes.

**Issue A: Tool choice validation**

Error:

```text
Tool choice is none, but model called a tool
```

The second completion request, which followed tool execution, did not include the tools configuration. The model still attempted to call a tool, resulting in a validation error.

**Solution:**

- Removed the conflicting `tool_choice: "none"` terminator.
- Omitted the tools configuration from the final completion request.
- Added a system instruction directing the model to respond in natural language after receiving tool results.

**Issue B: Optional parameters returning null**

Error:

```text
parameters for tool searchProducts did not match schema:
/category expected string, but got null
```

The model sometimes returned `null` for optional properties instead of omitting them. Groq's server-side schema validation rejected these responses.

**Solution:**

- Updated optional tool properties to support both string and null values.
- Included null in the relevant enum definitions.
- Normalized incoming values using Zod in the handler.

**Issue C: TypeScript union-type incompatibility**

Error occurred when accessing:

```typescript
toolCall.function
```

The OpenAI v6 SDK defines `ChatCompletionMessageToolCall` as a union of different tool-call variants.

**Solution:**

Added a type guard before accessing function-specific properties:

```typescript
if (toolCall.type !== "function") continue;
```

This allowed TypeScript to correctly narrow the type before accessing the function payload.

### 2. Stripe Webhook Route Mismatch

**Problem:**

Orders were not appearing in Sanity after successful Stripe checkouts.

The issue was caused by a mismatch between the webhook route and the Stripe CLI forwarding URL.

The route was initially configured as:

```text
app/api/stripe/webhooks/route.ts
```

However, Stripe CLI was forwarding events to:

```text
/api/stripe/webhook
```

The plural and singular route names did not match, resulting in 404 responses.

**Solution:**

Renamed the route directory to:

```text
app/api/stripe/webhook/route.ts
```

Also implemented webhook idempotency using `session.id` to prevent duplicate order creation when Stripe retries webhook events.

### 3. Sanity Authentication and Write Permissions

**Problem:**

Sanity write operations returned:

```text
401 Session not found
```

The underlying issue was an invalidated write token following a subsequent `sanity login`.

**Solution:**

- Generated a fresh robot token with the Editor role.
- Updated the application's Sanity write credentials.
- Configured `useCdn: false` on the write client to ensure write operations use the appropriate API endpoint.

---

## Key Features

- Full-stack e-commerce functionality.
- Product discovery and filtering.
- Real-time stock validation.
- Secure authentication with Clerk.
- Stripe-powered checkout and webhook processing.
- Customer order history.
- AI-powered natural-language product discovery.
- AI-assisted order status lookup.
- Administrative inventory management.
- Order processing and status tracking.
- AI-powered inventory insights and low-stock alerts.
- Sanity-powered content management.

---

## Deployment

The application is deployed using Vercel.

Before deploying, ensure that:

1. All production environment variables are configured.
2. Stripe webhook endpoints point to the production application.
3. Sanity API credentials have the required permissions.
4. Clerk production authentication settings are configured.
5. The Groq API key is securely configured.

---

## Repository

**GitHub:** https://github.com/Vivelune/roastandrecover

---

**Built with Next.js, TypeScript, Sanity, Stripe, Clerk, and Groq.**

*Roast & Recover — Slow mornings. Intentional living.*
