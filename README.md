# Spreadsheet - Real-time Collaborative Editor

A lightweight, real-time collaborative spreadsheet application built with Next.js, TypeScript, Tailwind CSS, and Firebase. Perfect for team collaboration with live synchronization and presence awareness.

## Features

### Core Features
- ✅ Real-time document synchronization across multiple users
- ✅ Google Authentication and email/password signup with display names
- ✅ Formula support: `=SUM(range)`, `=AVERAGE(range)`, `=COUNT(range)`
- ✅ Basic arithmetic expressions in cells
- ✅ User presence indicators showing active collaborators
- ✅ Write-state indicators (syncing, synced, error)
- ✅ Document dashboard with collaboration history

### Bonus Features
- ✅ Keyboard navigation (Arrow keys, Tab, Enter)
- ✅ Cell editing with formula bar
- ✅ User-assigned colors for presence identification
- ✅ Auto-saving with conflict resolution

## Architecture

### Technology Stack
- **Frontend**: Next.js 16 (App Router), React 18, TypeScript
- **Styling**: Tailwind CSS
- **Real-time Database**: Firebase (Firestore + Realtime Database)
- **Authentication**: Firebase Auth

### Key Design Decisions

**Real-time Sync Strategy**:
- Firestore handles persistent cell data with real-time listeners
- Firebase Realtime Database tracks ephemeral presence data
- Implements last-write-wins conflict resolution with version tracking

**Formula Evaluation**:
- Safe formula parsing with RegExp-based extraction
- Supports range references (A1:B10) with proper cell lookup
- Caches computed values as `rawValue` for performance

**Presence System**:
- Users broadcast presence to `/documents/{docId}/presence/{userId}`
- Keep-alive updates every 5 seconds
- Auto-cleanup on page navigation or disconnect

**State Management**:
- React Context API for auth and spreadsheet state
- No external state management needed for project scope
- Type-safe contexts with proper error boundaries

## Setup

### Prerequisites
- Node.js 18.17+
- Firebase project (free tier works)

### Installation

1. **Clone the repository**:
```bash
git clone <repo-url>
cd trademarkia
```

2. **Install dependencies**:
```bash
npm install
```

3. **Configure Firebase**:
	 - Create a Firebase project at [firebase.google.com](https://firebase.google.com)
	 - Enable Firestore Database (test mode for development)
	 - Enable Realtime Database
	 - Enable Google Sign-In in Authentication
	 - Copy your project credentials

4. **Set environment variables**:
```bash
cp .env.local.example .env.local
```

Edit `.env.local` with your Firebase credentials:
```
NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_domain.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_bucket.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
NEXT_PUBLIC_FIREBASE_DATABASE_URL=https://your_project.firebaseio.com
```

5. **Start development server**:
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Usage

### Getting Started
1. Sign up with email/password or Google
2. Enter your display name (for presence visibility)
3. Create a new spreadsheet or open an existing one
4. Start editing!

### Keyboard Shortcuts
- **Arrow keys**: Navigate between cells
- **Tab**: Move to next cell
- **Shift+Tab**: Move to previous cell
- **Enter**: Confirm edit and move down
- **Escape**: Cancel current edit
- **Double-click**: Enter edit mode

### Formulas
Enter formulas starting with `=`:
- `=SUM(A1:A10)` - Sum range of cells
- `=AVERAGE(B1:B5)` - Average of range
- `=COUNT(C1:C10)` - Count non-empty cells
- `=A1+B1*2` - Basic arithmetic

## Project Structure

```
src/
├── app/                          # Next.js App Router
│   ├── layout.tsx               # Root layout with providers
│   ├── page.tsx                 # Home/dashboard
│   ├── editor/[id]/
│   │   └── page.tsx             # Spreadsheet editor
│   └── api/                     # API routes
├── components/
│   ├── auth/
│   │   └── auth-form.tsx        # Sign in/up form
│   ├── dashboard/
│   │   └── dashboard.tsx        # Document list
│   └── editor/
│       ├── grid-cell.tsx        # Cell input component
│       └── spreadsheet-editor.tsx # Main grid
├── config/
│   └── firebase.ts              # Firebase initialization
├── lib/
│   ├── cell-utils.ts            # Cell reference parsing
│   └── formula-parser.ts        # Formula evaluation
├── store/
│   ├── auth-context.tsx         # Auth state
│   └── spreadsheet-context.tsx  # Document state
└── types/
		└── index.ts                 # TypeScript types
```

## Firestore Rules Setup

### Firestore Rules
```javascript
rules_version = '2';
service cloud.firestore {
	match /databases/{database}/documents {
		match /users/{uid} {
			allow read, write: if request.auth.uid == uid;
		}
		match /documents/{docId} {
			allow read, write: if request.auth.uid in resource.data.collaborators;
			allow create: if request.auth.uid != null;
		}
	}
}
```

### Realtime Database Rules
```json
{
	"rules": {
		"documents": {
			"{docId}": {
				".read": "true",
				".write": "true",
				"presence": {
					"{userId}": {
						".read": "true",
						".write": "auth.uid == $userId"
					}
				}
			}
		}
	}
}
```

## Development

### Build
```bash
npm run build
```

### Linting
```bash
npm run lint
```

### Type Checking
```bash
npx tsc --noEmit
```

## Deployment

### Deploy to Vercel
```bash
vercel
```

Add your Firebase environment variables in Vercel project settings.

### Deploy to Other Platforms
Build and deploy using:
```bash
npm run build
npm run start
```

## API Design

### Firestore Schema

**Users Collection** (`/users/{uid}`)
```typescript
{
	id: string;
	email: string;
	displayName: string;
	color: string;
}
```

**Documents Collection** (`/documents/{docId}`)
```typescript
{
	id: string;
	title: string;
	ownerId: string;
	createdAt: Timestamp;
	updatedAt: Timestamp;
	cells: {
		"0_0": {
			value: string;
			formula?: string;
			rawValue?: number | string;
			lastModifiedBy: string;
			lastModifiedAt: number;
			version: number;
		}
	};
	collaborators: string[];
	public: boolean;
}
```

### Real-time Database Schema

**Presence** (`/documents/{docId}/presence/{userId}`)
```typescript
{
	userId: string;
	documentId: string;
	displayName: string;
	color: string;
	cursor?: { row: number; column: number };
	lastSeen: number;
}
```

## Performance Considerations

1. **Cell Updates**: Batched updates using Firestore's optimized writes
2. **Presence**: Keep-alive interval set to 5s to balance freshness and cost
3. **Rendering**: React keys optimize list rendering
4. **Formula Caching**: Computed values stored in `rawValue` to avoid recalculation

## Known Limitations

- Grid size is fixed (50 rows x 26 columns) for simplicity
- No column/row resizing in MVP
- No cell formatting (bold, italic, colors) in MVP
- No data export/import in MVP
- Basic conflict resolution (last-write-wins)

## Future Enhancements

- [ ] Column/row drag-to-resize
- [ ] Cell formatting (bold, italic, color, alignment)
- [ ] Undo/Redo with operation history
- [ ] Data export (CSV, Excel)
- [ ] Shared document link generation
- [ ] Comment threads on cells
- [ ] Cell validation rules
- [ ] Dynamic grid sizing
- [ ] Search and replace functionality

## Troubleshooting

### Firebase Authentication Errors
- Verify credentials in `.env.local`
- Enable Google Sign-In in Firebase console
- Check Firebase project permissions

### Real-time Sync Issues
- Check browser's network tab
- Verify Firestore/RTDB rules are correct
- Look for console errors in browser dev tools

### Formula Not Working
- Ensure formula starts with `=`
- Check cell references are valid (e.g., `A1` not `a1`)
- Use uppercase for column letters

## Contributing

1. Create a feature branch
2. Make incremental commits
3. Submit PR with description
4. Ensure TypeScript has no errors

## License

MIT License - see LICENSE file for details

## Support

For issues or questions:
1. Check the troubleshooting section
2. Review Firebase documentation
3. Open an issue in the repository
