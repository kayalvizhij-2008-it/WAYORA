# WAYORA
### Navigate Beyond Barriers. Experience Freedom Without Limits.

<p align="center">
  <strong>An Inclusive Accessibility & Intelligent Mobility Platform</strong>
</p>

<p align="center">
  Making everyday mobility more accessible, understandable, and independent for everyone.
</p>

---

## 🌍 About WAYORA

Mobility should never be a privilege limited by physical, sensory, or environmental barriers.

For millions of people, navigating everyday spaces can involve inaccessible pathways, unexpected obstacles, difficult crossings, confusing directions, and a lack of accessible travel information.

**WAYORA** is an inclusive accessibility and mobility platform designed to make navigating the world easier and more independent.

By bringing together intelligent navigation, camera-based obstacle awareness, multilingual voice interaction, and disability-aware experiences, WAYORA aims to create a more accessible connection between people and the places around them.

Our goal is simple:

**Make every journey more accessible. Make every individual more independent.**

## ✨ Our Vision

To build an inclusive mobility ecosystem where accessibility is considered from the beginning, rather than treated as an additional feature.

WAYORA envisions a world where people can navigate public spaces, understand their surroundings, access relevant assistance, and make informed mobility decisions with greater confidence.

## 🚀 Key Features

### 1. Accessible Navigation
- Accessibility-oriented route guidance.
- Mobility-aware navigation experiences.
- Support for identifying potential barriers along a journey.
- Focus on more usable and inclusive travel experiences.

### 2. AI-Powered Obstacle Awareness
- Camera-based environmental awareness.
- Identification of visible obstacles in the user's surroundings.
- Potential hazard notifications.
- Assistance in understanding nearby environmental conditions.

### 3. Multilingual Voice Assistant
- Voice-based interaction for accessible platform navigation.
- Natural-language assistance.
- Support for multilingual communication.
- Designed to make essential functionality easier to access without depending entirely on visual interaction.

### 4. Disability-Specific Experiences
- Separate accessibility workflows for different user requirements.
- Interface experiences designed around individual accessibility needs.
- Reduced interaction complexity.
- More inclusive ways to access navigation and assistance.

### 5. Inclusive Mobility Experience
- Accessibility as a core design principle.
- User-centred interaction.
- Clear information presentation.
- Focus on dignity, independence, and usability.

## 💡 What Makes WAYORA Different?

WAYORA is not intended to be another conventional map or navigation application.

Traditional navigation primarily focuses on reaching a destination.

WAYORA focuses on a broader question:

**Can a person reach that destination in a way that is accessible to them?**

| Conventional navigation | WAYORA's vision |
|---|---|
| Destination-focused directions | Accessibility-oriented mobility |
| General route information | Barrier-aware travel experiences |
| Primarily visual interaction | Multilingual voice interaction |
| One general user experience | Disability-aware workflows |
| Limited environmental context | Camera-based obstacle awareness |

## 🧠 Technology Approach

WAYORA brings together technologies across intelligent mobility and accessibility.

Potential technical components include:

- **Frontend:** Responsive web/mobile interface.
- **Mapping:** Interactive maps and location-aware navigation.
- **Computer Vision:** Camera-based obstacle recognition.
- **Artificial Intelligence:** Environmental understanding and intelligent assistance.
- **Speech Technology:** Voice interaction and multilingual communication.
- **Backend:** APIs and services for application functionality.
- **Geospatial Technology:** Location and route-related information.

*The exact implementation and integrations should be documented according to the current repository.*

## 🏗️ System Architecture

```text
                 WAYORA
                    |
       +------------+------------+
       |            |            |
   Accessible    Intelligent   Inclusive
   Navigation    Assistance    Interaction
       |            |            |
   Route &       Camera-based   Voice &
   Location      Awareness      Language
       |            |            |
       +------------+------------+
                    |
            Accessibility Layer
                    |
          Disability-Aware Workflows
                    |
           Unified User Experience
```

## 🌱 Social Impact

WAYORA aims to contribute to:

- Greater independence in everyday mobility.
- Improved accessibility awareness.
- More inclusive digital experiences.
- Better access to navigation assistance.
- Reduced barriers to participating in everyday activities.
- Technology that places human needs at the centre of innovation.

## 🔮 Future Scope

WAYORA can evolve into a broader intelligent accessibility ecosystem through:

- Real-time accessibility information for public spaces.
- Improved obstacle and pathway understanding.
- More detailed accessibility-aware route recommendations.
- Expanded regional language support.
- Personalised accessibility preferences.
- Community-supported accessibility information.
- Integration with compatible assistive technologies.
- Advanced environmental perception and contextual assistance.

## 🛠️ Getting Started

### Prerequisites

Install the tools required by the project:

- Git
- Node.js and npm (if using the JavaScript frontend)
- Python (if using the Python backend)

### Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/WAYORA.git
cd WAYORA
```

### Install Dependencies

For a Node.js frontend:

```bash
npm install
```

For a Python backend, if included:

```bash
pip install -r requirements.txt
```

### Run the Application

Frontend:

```bash
npm run dev
```

Backend:

Run the backend using the startup command documented in its respective directory.

> Refer to the project-specific configuration and environment variables before running the application.

## 📁 Project Structure

```text
WAYORA/
│
├── frontend/
│   ├── src/
│   ├── public/
│   └── package.json
│
├── backend/
│   ├── app/
│   └── requirements.txt
│
├── docs/
│
├── README.md
└── .gitignore
```

*Illustrative structure: update it to match the actual repository.*

## 🤝 Contributing

We welcome contributions that help make digital mobility more inclusive.

1. Fork the repository.
2. Create a feature branch.
3. Implement your improvement.
4. Test your changes.
5. Submit a pull request with a clear description.

Contributions involving accessibility, usability, intelligent mobility, and assistive technologies are especially welcome.

## ❤️ Our Philosophy

Accessibility is not an optional feature.

It is a fundamental part of building technology for people.

WAYORA stands for a future where the ability to move, explore, and participate in everyday life is not limited by barriers.

<p align="center">
  <strong>WAYORA — Navigate Beyond Barriers. Experience Freedom Without Limits.</strong>
</p>

---

## Run WAYORA locally

```bash
# backend
cd backend && python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# frontend
cd frontend && npm install && npm run dev
```

The site opens at `http://127.0.0.1:5173` and calls the API through the Vite proxy.

## Accounts, cloud reports and photos

WAYORA works with no cloud account. To let people sign in, keep their barrier
reports in the cloud and store evidence photos, create a Supabase project and run
`backend/schema_supabase.sql`. Then set `SUPABASE_URL`, `SUPABASE_ANON_KEY` and
`SUPABASE_SERVICE_ROLE_KEY` on the server, and `VITE_SUPABASE_URL` with
`VITE_SUPABASE_ANON_KEY` for the frontend build. The anon key is public; the
service-role key stays on the server only.

## Live site

- Website: <https://wayora-opal.vercel.app>
- API health: <https://wayora-api.vercel.app/api/health>

## Deployment

- Frontend: Vercel, output `dist`, `/api` forwarded to the API project.
- API: Vercel Python function in `backend/`, FastAPI app, health check `/api/health`.
- The Render blueprint in `render.yaml` is an alternative host for the API.

Step-by-step instructions are in [`docs/SETUP.md`](docs/SETUP.md).

---

<p align="center">
  Built with purpose. Designed for inclusion. Driven by impact.
</p>
