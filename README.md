# Mini CRM Platform - Xeno Internship Assignment

A comprehensive Customer Relationship Management (CRM) platform built with modern technologies and AI-powered features for Xeno's internship assignment.

## 🚀 Features

### Core Features
- **Customer Management**: Complete customer data management with segmentation
- **Order Management**: Order tracking and analytics
- **Campaign Management**: AI-powered campaign creation and automation
- **Real-time Analytics**: Live dashboard with charts and insights
- **Authentication**: Google OAuth 2.0 with JWT sessions

### AI-Powered Features
- **Natural Language to Segment Rules**: Convert plain English to database queries
- **AI Message Suggestions**: Generate personalized campaign messages
- **Campaign Insight Summarizer**: Human-readable campaign performance insights
- **Auto-tagging**: AI-suggested campaign tags based on content and rules

### Advanced Features
- **Rule Builder UI**: Drag-and-drop interface for audience segmentation
- **Real-time Updates**: WebSocket-based live delivery status updates
- **Dark Mode**: Complete dark/light theme support
- **Responsive Design**: Mobile-first responsive UI
- **Audit Logging**: Complete audit trail for all actions
- **Rate Limiting**: API rate limiting with Redis
- **Bulk Operations**: Bulk import for customers and orders

## 🏗️ Architecture

### Backend (Node.js + Express + MySQL + Kafka)
```
backend/
├── src/
│   ├── api/                 # REST API routes
│   ├── services/           # Business logic services
│   ├── models/             # Database models (Sequelize)
│   ├── middleware/         # Express middleware
│   ├── config/             # Configuration files
│   └── utils/              # Utility functions
├── database/               # Database initialization
└── tests/                  # Test files
```

### Frontend (Next.js + React + TypeScript)
```
frontend/
├── components/             # React components
│   ├── Layout/            # Layout components
│   ├── UI/                # Reusable UI components
│   ├── Charts/            # Chart components
│   └── Forms/             # Form components
├── contexts/              # React contexts
├── hooks/                 # Custom React hooks
├── lib/                   # Utility libraries
├── types/                 # TypeScript type definitions
└── pages/                 # Next.js pages
```

### Infrastructure
- **Database**: MySQL 8.0 with Sequelize ORM
- **Message Queue**: Apache Kafka for pub-sub architecture
- **Cache**: Redis for rate limiting and session management
- **Authentication**: Google OAuth 2.0 + JWT
- **Real-time**: Socket.IO for live updates
- **AI**: OpenAI GPT-3.5 for natural language processing

## 🛠️ Technology Stack

### Backend
- **Node.js** 18+ with Express.js
- **MySQL** 8.0 with Sequelize ORM
- **Apache Kafka** for message queuing
- **Redis** for caching and rate limiting
- **JWT** for authentication
- **OpenAI API** for AI features
- **Socket.IO** for real-time communication
- **Swagger** for API documentation

### Frontend
- **Next.js** 14 with React 18
- **TypeScript** for type safety
- **Tailwind CSS** for styling
- **Framer Motion** for animations
- **React Query** for data fetching
- **React Hook Form** for form management
- **Recharts** for data visualization
- **React DnD** for drag-and-drop

### DevOps & Deployment
- **Docker** & Docker Compose
- **Vercel** for frontend deployment
- **Railway/Render** for backend deployment

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- Docker & Docker Compose
- MySQL 8.0
- Redis
- Apache Kafka

### Local Development

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd Xeno_submission
   ```

2. **Set up environment variables**
   ```bash
   # Backend
   cp backend/env.example backend/.env
   # Edit backend/.env with your configuration
   
   # Frontend
   cp frontend/env.local.example frontend/.env.local
   # Edit frontend/.env.local with your configuration
   ```

3. **Start infrastructure services**
   ```bash
   docker-compose up -d mysql kafka redis
   ```

4. **Install dependencies**
   ```bash
   # Install root dependencies
   npm install
   
   # Install backend dependencies
   cd backend && npm install
   
   # Install frontend dependencies
   cd ../frontend && npm install
   ```

5. **Start the development servers**
   ```bash
   # From root directory
   npm run dev
   ```

   This will start:
   - Backend API on http://localhost:3001
   - Frontend on http://localhost:3000
   - API Documentation on http://localhost:3001/api-docs

### Environment Variables

#### Backend (.env)
```env
# Database
DB_HOST=localhost
DB_PORT=3306
DB_NAME=crm_platform
DB_USER=crm_user
DB_PASSWORD=crm_password

# Kafka
KAFKA_BROKER=localhost:9092
KAFKA_CLIENT_ID=crm-backend

# Redis
REDIS_URL=redis://localhost:6379

# JWT
JWT_SECRET=your-super-secret-jwt-key
JWT_EXPIRES_IN=7d

# Google OAuth
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_CALLBACK_URL=http://localhost:3001/auth/google/callback

# OpenAI
OPENAI_API_KEY=your-openai-api-key

# Server
PORT=3001
NODE_ENV=development
```

#### Frontend (.env.local)
```env
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=your-super-secret-nextauth-key
API_BASE_URL=http://localhost:3001
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
SOCKET_URL=http://localhost:3001
```

## 📊 API Documentation

The API is fully documented with Swagger. Once the backend is running, visit:
- **Swagger UI**: http://localhost:3001/api-docs

### Key API Endpoints

#### Authentication
- `GET /api/auth/google` - Initiate Google OAuth
- `GET /api/auth/google/callback` - OAuth callback
- `GET /api/auth/me` - Get current user
- `POST /api/auth/logout` - Logout user

#### Customers
- `GET /api/customers` - List customers with filtering
- `POST /api/customers` - Create customer
- `POST /api/customers/bulk` - Bulk import customers
- `GET /api/customers/:id` - Get customer details
- `PUT /api/customers/:id` - Update customer
- `DELETE /api/customers/:id` - Delete customer

#### Orders
- `GET /api/orders` - List orders with filtering
- `POST /api/orders` - Create order
- `POST /api/orders/bulk` - Bulk import orders
- `GET /api/orders/analytics/overview` - Order analytics

#### Campaigns
- `GET /api/campaigns` - List campaigns
- `POST /api/campaigns` - Create campaign
- `POST /api/campaigns/:id/launch` - Launch campaign
- `GET /api/campaigns/:id/audience` - Get campaign audience
- `POST /api/campaigns/ai/natural-language` - Convert natural language to rules
- `POST /api/campaigns/ai/message-suggestions` - Get AI message suggestions

#### Analytics
- `GET /api/analytics/dashboard` - Dashboard analytics
- `GET /api/analytics/customers` - Customer analytics
- `GET /api/analytics/campaigns` - Campaign analytics
- `GET /api/analytics/export/:type` - Export data

## 🤖 AI Features

### 1. Natural Language to Segment Rules
Convert plain English queries to structured database rules:
```
Input: "Customers who spent more than 5000 but haven't ordered in 3 months"
Output: {
  "conditions": [
    {"field": "total_spent", "operator": "greater_than", "value": 5000},
    {"field": "last_order_date", "operator": "less_than", "value": "3 months ago"}
  ],
  "logic": "AND"
}
```

### 2. AI Message Suggestions
Generate personalized campaign messages based on objectives and audience:
- Multiple tone options (friendly, professional, urgent, casual)
- Personalization placeholders ({{name}}, {{total_spent}}, etc.)
- Call-to-action suggestions

### 3. Campaign Insight Summarizer
Convert raw campaign statistics into human-readable insights:
```
"Your campaign reached 2,134 users. 1,912 messages delivered. 
High-value customers (> ₹20K spend) had a 97% delivery rate."
```

### 4. Auto-tagging
AI-suggested tags based on campaign content and rules:
- Customer lifecycle tags (New Customer, Retention, Reactivation)
- Value segment tags (High Value, Medium Value, Low Value)
- Campaign type tags (Promotional, Educational, Transactional)

## 🎨 UI/UX Features

### Rule Builder
- Drag-and-drop interface for creating audience segments
- Real-time audience size preview
- Support for complex AND/OR logic
- Field validation and error handling

### Dashboard
- Real-time metrics and KPIs
- Interactive charts and visualizations
- Campaign performance tracking
- Top customers and revenue analytics

### Dark Mode
- Complete dark/light theme support
- System preference detection
- Smooth theme transitions
- Consistent design across all components

### Responsive Design
- Mobile-first approach
- Tablet and desktop optimizations
- Touch-friendly interactions
- Adaptive layouts

## 🔧 Development

### Code Structure
The project follows a clean architecture pattern with clear separation of concerns:

- **Models**: Database schema and relationships
- **Services**: Business logic and external API integrations
- **Controllers**: Request handling and response formatting
- **Middleware**: Authentication, validation, and error handling
- **Utils**: Helper functions and utilities

### Testing
```bash
# Backend tests
cd backend && npm test

# Frontend tests
cd frontend && npm test
```

### Code Quality
- ESLint for code linting
- Prettier for code formatting
- TypeScript for type safety
- Husky for git hooks

## 🚀 Deployment

### Backend Deployment (Railway/Render)
1. Connect your GitHub repository
2. Set environment variables
3. Deploy automatically on push

### Frontend Deployment (Vercel)
1. Connect your GitHub repository
2. Set environment variables
3. Deploy automatically on push

### Docker Deployment
```bash
# Build and start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

## 📈 Performance Optimizations

### Backend
- Database indexing on frequently queried fields
- Redis caching for rate limiting and sessions
- Kafka for asynchronous processing
- Connection pooling for database connections
- Batch processing for bulk operations

### Frontend
- Next.js automatic code splitting
- React Query for efficient data fetching
- Image optimization with Next.js
- Lazy loading for components
- Memoization for expensive calculations

## 🔒 Security Features

- JWT-based authentication
- Rate limiting with Redis
- Input validation and sanitization
- SQL injection prevention with Sequelize
- CORS configuration
- Helmet.js for security headers
- Audit logging for all actions

## 🐛 Known Limitations

1. **AI API Rate Limits**: OpenAI API has rate limits that may affect high-volume usage
2. **Kafka Consumer**: Currently single consumer instance (can be scaled horizontally)
3. **File Uploads**: No file upload functionality implemented
4. **Email Templates**: Basic email templates (can be enhanced with rich editor)
5. **Mobile App**: Web-only (can be extended with React Native)

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 👥 Team

Built as part of Xeno's internship assignment with focus on:
- Clean, maintainable code
- Modern development practices
- Comprehensive documentation
- Production-ready features

## 📞 Support

For questions or support, please contact the development team or create an issue in the repository.

---

**Note**: This is a demonstration project built for Xeno's internship assignment. It showcases modern full-stack development practices with AI integration and real-time features.