# Frontend Setup & Installation Guide

## Prerequisites

Before you begin, ensure you have:
- **Node.js**: v18.0.0 or higher ([download here](https://nodejs.org))
- **npm**: v9.0.0 or higher (comes with Node.js)
- **Git**: For version control
- **Backend**: Flask API running at `http://localhost:5000`

## Installation Steps

### 1. Navigate to Frontend Directory

```bash
cd Lang-Portal/frontend
```

### 2. Install Dependencies

```bash
npm install
```

This will install all required packages listed in `package.json`:
- React and React Router
- TypeScript
- Tailwind CSS and PostCSS
- Axios
- Recharts
- Lucide React icons
- Development tools (Vite, ESLint, etc.)

The installation may take 2-5 minutes depending on your internet connection.

### 3. Configure Backend URL (Optional)

The default backend URL is `http://localhost:5000`. To use a different URL:

Create or edit `.env.local`:

```env
VITE_API_BASE_URL=http://localhost:5000
```

Examples:
```env
# Local development
VITE_API_BASE_URL=http://localhost:5000

# Remote server
VITE_API_BASE_URL=https://api.example.com

# Docker container
VITE_API_BASE_URL=http://host.docker.internal:5000
```

### 4. Start Development Server

```bash
npm run dev
```

You should see output like:
```
  VITE v5.0.0  ready in 234 ms

  ➜  Local:   http://localhost:5173/
  ➜  press h to show help
```

Open `http://localhost:5173` in your browser.

## Verification

### Check Installation

```bash
# Verify Node.js
node --version

# Verify npm
npm --version

# Check installed dependencies
npm list --depth=0
```

### Verify Backend Connection

In your browser console:
```javascript
fetch('http://localhost:5000/api/dashboard/quick_stats')
  .then(r => r.json())
  .then(d => console.log(d))
```

You should see JSON data from the backend.

## Available npm Scripts

```bash
# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview

# Run ESLint
npm run lint
```

## Troubleshooting

### Port 5173 Already in Use

```bash
# Use a different port
npm run dev -- --port 3000
```

Then access at `http://localhost:3000`

### Module Not Found Errors

```bash
# Clean install
rm -rf node_modules package-lock.json
npm install
```

### Backend Connection Errors

1. Verify backend is running:
   ```bash
   curl http://localhost:5000/api/dashboard/quick_stats
   ```

2. Check `.env.local`:
   ```bash
   cat .env.local
   ```

3. Verify VITE_API_BASE_URL in browser:
   - Open browser dev tools
   - Check network requests
   - API calls should go to your configured URL

### TypeScript Errors

```bash
# Rebuild TypeScript
npm run build
```

### Styling Issues

```bash
# Rebuild Tailwind CSS
npm run dev
```

## Project Structure After Installation

```
frontend/
├── node_modules/           # Installed packages (created by npm install)
├── src/                    # Source code
│   ├── components/
│   │   ├── ui/            # Base UI components
│   │   ├── layouts/
│   │   └── activities/
│   ├── pages/             # Route components
│   ├── lib/               # API and utilities
│   ├── config/            # Configuration
│   ├── types/             # TypeScript definitions
│   ├── App.tsx            # Main component
│   ├── main.tsx           # Entry point
│   └── index.css          # Styles
├── public/                # Static assets (if any)
├── dist/                  # Production build (created by npm run build)
├── .env.local             # Environment configuration
├── package.json           # Dependencies list
├── vite.config.ts         # Vite configuration
├── tailwind.config.js     # Tailwind configuration
├── tsconfig.json          # TypeScript configuration
└── README.md              # Project documentation
```

## Development Workflow

### 1. Start the Development Server
```bash
npm run dev
```

### 2. Make Code Changes
- Edit files in `src/`
- Changes are automatically hot-reloaded

### 3. View Application
- Open `http://localhost:5173`
- See live updates as you code

### 4. Check for Errors
- TypeScript errors appear in terminal
- Console errors appear in browser dev tools

### 5. Commit Changes
```bash
git add .
git commit -m "Description of changes"
```

## Building for Production

### Create Production Build
```bash
npm run build
```

This creates an optimized `dist/` folder ready for deployment.

### Preview Production Build
```bash
npm run preview
```

### Deploy
The `dist/` folder can be deployed to:
- Static hosting (Netlify, Vercel, GitHub Pages)
- Docker container
- Traditional web server (Nginx, Apache)

## Environment Configuration for Deployment

### Example `.env.local` for Production
```env
VITE_API_BASE_URL=https://api.yourdomainname.com
```

### Build with Different URLs
```bash
# Development
VITE_API_BASE_URL=http://localhost:5000 npm run build

# Staging
VITE_API_BASE_URL=https://staging-api.example.com npm run build

# Production
VITE_API_BASE_URL=https://api.example.com npm run build
```

## Docker Development (Optional)

### Dockerfile for Development
```dockerfile
FROM node:18-alpine

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm install

# Copy source
COPY . .

# Expose port
EXPOSE 5173

# Start dev server
CMD ["npm", "run", "dev"]
```

### Build and Run Docker Image
```bash
docker build -t bangla-frontend .
docker run -p 5173:5173 bangla-frontend
```

## Additional Resources

- [Vite Documentation](https://vitejs.dev/guide/)
- [React Documentation](https://react.dev)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
- [Tailwind CSS Guide](https://tailwindcss.com/docs)
- [Axios Documentation](https://axios-http.com/docs)

## Support & Debugging

### Enable Verbose Logging
```bash
npm run dev -- --debug
```

### Check Package Versions
```bash
npm list
```

### Update Packages
```bash
npm update
```

### Clean Up
```bash
npm cache clean --force
rm -rf node_modules package-lock.json
npm install
```

---

**Installation Complete!** 🎉

Your frontend is now ready for development. Start with `npm run dev` and begin coding!
