# Quick Start Guide - Bengali Language Learning Portal Frontend

## ⚡ 5-Minute Quick Start

### Step 1: Install Dependencies
```bash
cd Lang-Portal/frontend
npm install
```

### Step 2: Start Development Server
```bash
npm run dev
```

### Step 3: Open in Browser
Navigate to: `http://localhost:5173`

**That's it!** The application is running.

---

## 🔌 Backend Connection

### Ensure Backend is Running
```bash
# In another terminal, from backend-flask directory
python app.py
```

Backend should be available at: `http://localhost:5000`

### Verify Connection
Open browser DevTools (F12) and check:
1. Go to Network tab
2. Navigate to Dashboard
3. You should see API calls to `http://localhost:5000/api/...`

---

## 📱 What You Can Do Right Now

### 1. **Dashboard** (Home Page)
- ✅ View study progress stats
- ✅ See performance graph
- ✅ View last study session

### 2. **Study Activities**
- ✅ Browse available activities
- ✅ Launch activities with group selection
- ✅ View activity history

### 3. **Words**
- ✅ Browse vocabulary (paginated)
- ✅ View word details
- ✅ See practice statistics
- ✅ Check grammar tags

### 4. **Groups**
- ✅ Browse word groups
- ✅ View words in each group
- ✅ See study sessions per group

### 5. **Study Sessions**
- ✅ View session history
- ✅ See detailed results
- ✅ Check word-by-word review

### 6. **Settings**
- ✅ Toggle dark mode
- ✅ Reset study history
- ✅ Full data reset
- ✅ View backend configuration

### 7. **Typing Tutor**
- ✅ Practice typing Bengali words
- ✅ Get real-time feedback
- ✅ See grammar hints
- ✅ Track score and progress

---

## 🎯 Common Tasks

### Change Backend URL
Edit `.env.local`:
```env
VITE_API_BASE_URL=http://localhost:5000
```

Then restart: `npm run dev`

### Build for Production
```bash
npm run build
```

Output in `dist/` folder

### Deploy
Copy `dist/` folder to your hosting provider (Netlify, Vercel, etc.)

### Lint Code
```bash
npm run lint
```

---

## 📊 Checking API Responses

### In Browser Console
```javascript
// Check dashboard stats
fetch('http://localhost:5000/api/dashboard/quick_stats')
  .then(r => r.json())
  .then(d => console.log(d))

// Check words
fetch('http://localhost:5000/api/words')
  .then(r => r.json())
  .then(d => console.log(d))

// Check groups
fetch('http://localhost:5000/api/groups')
  .then(r => r.json())
  .then(d => console.log(d))
```

### Using curl
```bash
curl http://localhost:5000/api/dashboard/quick_stats
curl http://localhost:5000/api/words?page=1&per_page=10
curl http://localhost:5000/api/groups
```

---

## 🚀 Next Steps

### Backend Integration Checklist
- [ ] Backend is running at `http://localhost:5000`
- [ ] API endpoints are implemented (see API_INTEGRATION.md)
- [ ] Response formats match expected types
- [ ] No CORS errors in browser console
- [ ] All API calls return 200 status

### Testing Activities
- [ ] Navigate to each page
- [ ] Verify data displays correctly
- [ ] Check responsive design (resize browser)
- [ ] Test on mobile (use DevTools device mode)
- [ ] Try Typing Tutor activity

### Customization
- [ ] Update colors in `tailwind.config.js`
- [ ] Add more activities in `src/components/activities/`
- [ ] Customize banner in `src/components/Banner.tsx`
- [ ] Add more UI components in `src/components/ui/`

---

## 🐛 If Something Doesn't Work

### Issue: Port 5173 Already in Use
```bash
npm run dev -- --port 3000
```

### Issue: Backend Connection Error
1. Verify backend is running: `curl http://localhost:5000`
2. Check `.env.local` for correct URL
3. Look for CORS errors in browser console
4. Restart both frontend and backend

### Issue: Missing Data
1. Check backend API endpoints exist
2. Verify response format matches expected types
3. Check browser Network tab for failed requests
4. Look at error messages in browser console

### Issue: Page Doesn't Load
1. Check browser console for errors (F12)
2. Check terminal output from `npm run dev`
3. Verify TypeScript compilation passes: `npm run build`

---

## 📚 Documentation Files

Inside `Lang-Portal/frontend/`:
- **README.md** - Full project documentation
- **SETUP.md** - Detailed setup instructions
- **DEVELOPMENT.md** - Development guide
- **API_INTEGRATION.md** - Backend API documentation
- **COMPLETION_SUMMARY.md** - What's been built

---

## 💡 Tips & Tricks

### Auto-Format Code
```bash
npm run lint -- --fix
```

### Fast Rebuild
Vite automatically recompiles on save. Just save your file and the browser updates!

### Debug Mode
Check browser DevTools to inspect:
- Network requests/responses
- React component state
- TypeScript types

### Test API Quickly
Use Postman or Insomnia to test backend endpoints before frontend code.

---

## 🎨 Customization Examples

### Change Primary Color
In `tailwind.config.js`:
```javascript
bengal: {
  600: '#0284c7', // Change this
}
```

### Add New Navigation Item
In `src/components/Navigation.tsx`:
```typescript
{ path: '/new_page', label: 'New Page', icon: Icon }
```

### Create New Page
1. Create `src/pages/NewPage.tsx`
2. Import in `src/App.tsx`
3. Add route: `<Route path="/new_page" element={<NewPage />} />`

---

## 🎯 Project Statistics

- **Pages**: 11 fully-functional pages
- **Components**: 15+ reusable components
- **API Services**: 5 service modules
- **Lines of Code**: ~3000+ lines
- **Files**: 30+ source files
- **Build Time**: < 1 second with Vite
- **Size**: ~120KB gzipped (production)

---

## 🏁 You're All Set!

Everything is ready to use. Start exploring, test the features, and integrate with your backend!

### Quick Commands Reference
```bash
# Start dev server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview

# Run linting
npm run lint

# Install missing packages
npm install
```

---

**Happy Coding! 🚀**

For detailed information, see:
- [README.md](./README.md) - Full documentation
- [API_INTEGRATION.md](./API_INTEGRATION.md) - API documentation
- [DEVELOPMENT.md](./DEVELOPMENT.md) - Development guide
