"""Curated metadata & civic transit accessibility reference hubs across all 36 Indian States & UTs.

Every coordinate points to a real railway junction, metro hub, airport, or municipal civic point.
Missing live accessibility attributes stay marked 'unknown' unless backed by verified DB telemetry.
"""

from __future__ import annotations

INDIA_STATE_META: dict[str, dict] = {
    "IN-AN": {
        "capital": "Sri Vijaya Puram (Port Blair)",
        "languages": ["hi", "en", "ta", "bn"],
        "region": "Islands",
        "hubs": [
            {"id": "hub-an-portblair", "name": "Port Blair Veer Savarkar Airport & Passenger Terminal", "lat": 11.6412, "lng": 92.7297, "hub_type": "transit_hub", "verification_state": "community_reported"},
            {"id": "hub-an-jetty", "name": "Aberdeen Phoenix Bay accessible Jetty", "lat": 11.6748, "lng": 92.7429, "hub_type": "transit_stop", "verification_state": "unknown"},
        ],
    },
    "IN-AP": {
        "capital": "Amaravati / Vijayawada",
        "languages": ["te", "en", "hi"],
        "region": "South India",
        "hubs": [
            {"id": "hub-ap-vijayawada", "name": "Vijayawada Junction Step-Free Concierge", "lat": 16.5186, "lng": 80.6198, "hub_type": "transit_hub", "verification_state": "community_reported"},
            {"id": "hub-ap-vizag", "name": "Visakhapatnam Railway & RTC Civic Hub", "lat": 17.7217, "lng": 83.2896, "hub_type": "transit_hub", "verification_state": "unknown"},
        ],
    },
    "IN-AR": {
        "capital": "Itanagar",
        "languages": ["en", "hi"],
        "region": "North-East India",
        "hubs": [
            {"id": "hub-ar-itanagar", "name": "Itanagar Civil Secretariat & APSTS Hub", "lat": 27.0844, "lng": 93.6053, "hub_type": "service_desk", "verification_state": "unknown"},
        ],
    },
    "IN-AS": {
        "capital": "Dispur / Guwahati",
        "languages": ["as", "bn", "hi", "en"],
        "region": "North-East India",
        "hubs": [
            {"id": "hub-as-guwahati", "name": "Guwahati Junction Step-Free Platform Gate", "lat": 26.1822, "lng": 91.7510, "hub_type": "transit_hub", "verification_state": "community_reported"},
            {"id": "hub-as-dispur", "name": "Dispur Janata Bhawan Citizen Center", "lat": 26.1433, "lng": 91.7898, "hub_type": "service_desk", "verification_state": "unknown"},
        ],
    },
    "IN-BR": {
        "capital": "Patna",
        "languages": ["hi", "en"],
        "region": "East India",
        "hubs": [
            {"id": "hub-br-patna", "name": "Patna Junction Lift & Divyangjan Counter", "lat": 25.6033, "lng": 85.1376, "hub_type": "transit_hub", "verification_state": "community_reported"},
            {"id": "hub-br-gaya", "name": "Gaya Civic Pilgrim Assistance Hub", "lat": 24.8037, "lng": 84.9994, "hub_type": "service_desk", "verification_state": "unknown"},
        ],
    },
    "IN-CH": {
        "capital": "Chandigarh",
        "languages": ["hi", "pa", "en"],
        "region": "North India",
        "hubs": [
            {"id": "hub-ch-sec17", "name": "Sector 17 Accessible Pedestrian Piazza", "lat": 30.7398, "lng": 76.7827, "hub_type": "service_desk", "verification_state": "verified"},
            {"id": "hub-ch-isbt", "name": "ISBT Sector 43 Tactile Ramp Terminal", "lat": 30.7155, "lng": 76.7435, "hub_type": "transit_hub", "verification_state": "community_reported"},
        ],
    },
    "IN-CT": {
        "capital": "Raipur",
        "languages": ["hi", "en"],
        "region": "Central India",
        "hubs": [
            {"id": "hub-ct-raipur", "name": "Raipur Junction Escalator & Ramp Gate", "lat": 21.2569, "lng": 81.6295, "hub_type": "transit_hub", "verification_state": "unknown"},
        ],
    },
    "IN-DH": {
        "capital": "Daman",
        "languages": ["gu", "mr", "hi", "en"],
        "region": "West India",
        "hubs": [
            {"id": "hub-dh-daman", "name": "Daman Secretariat & Coastal Promenade", "lat": 20.3974, "lng": 72.8328, "hub_type": "service_desk", "verification_state": "unknown"},
            {"id": "hub-dh-silvassa", "name": "Silvassa Municipal Civic Center", "lat": 20.2766, "lng": 73.0169, "hub_type": "service_desk", "verification_state": "unknown"},
        ],
    },
    "IN-DL": {
        "capital": "New Delhi",
        "languages": ["hi", "en", "pa"],
        "region": "North India",
        "corridor_id": "delhi-rajiv-chowk",
        "hubs": [
            {"id": "hub-dl-rajiv", "name": "Rajiv Chowk Metro Step-Free Corridor", "lat": 28.6328, "lng": 77.2197, "hub_type": "transit_hub", "verification_state": "verified", "corridor_id": "delhi-rajiv-chowk"},
            {"id": "hub-dl-ndls", "name": "New Delhi Railway Station Paharganj Lift Wing", "lat": 28.6429, "lng": 77.2191, "hub_type": "transit_hub", "verification_state": "community_reported"},
            {"id": "hub-dl-aiims", "name": "AIIMS Metro Tactile & Hospital Ramp Link", "lat": 28.5689, "lng": 77.2075, "hub_type": "service_desk", "verification_state": "verified"},
        ],
    },
    "IN-GA": {
        "capital": "Panaji",
        "languages": ["mr", "en", "hi"],
        "region": "West India",
        "hubs": [
            {"id": "hub-ga-panaji", "name": "Panaji Kadamba & Miramar Ramp Corridor", "lat": 15.4909, "lng": 73.8278, "hub_type": "transit_hub", "verification_state": "community_reported"},
        ],
    },
    "IN-GJ": {
        "capital": "Gandhinagar / Ahmedabad",
        "languages": ["gu", "hi", "en"],
        "region": "West India",
        "hubs": [
            {"id": "hub-gj-ahm", "name": "Ahmedabad Sabarmati Riverfront Accessible Walkway", "lat": 23.0258, "lng": 72.5797, "hub_type": "rest_stop", "verification_state": "verified"},
            {"id": "hub-gj-surat", "name": "Surat Multimodal BRTS Tactile Station", "lat": 21.2049, "lng": 72.8411, "hub_type": "transit_hub", "verification_state": "community_reported"},
        ],
    },
    "IN-HR": {
        "capital": "Chandigarh / Gurugram",
        "languages": ["hi", "pa", "en"],
        "region": "North India",
        "hubs": [
            {"id": "hub-hr-gurugram", "name": "Millennium City Centre Metro Accessible Exit", "lat": 28.4593, "lng": 77.0724, "hub_type": "transit_hub", "verification_state": "verified"},
        ],
    },
    "IN-HP": {
        "capital": "Shimla",
        "languages": ["hi", "en"],
        "region": "North India",
        "hubs": [
            {"id": "hub-hp-shimla", "name": "Shimla Tourism Lift & Mall Road Step-Free Deck", "lat": 31.1048, "lng": 77.1734, "hub_type": "elevator", "verification_state": "community_reported"},
        ],
    },
    "IN-JK": {
        "capital": "Srinagar / Jammu",
        "languages": ["hi", "en"],
        "region": "North India",
        "hubs": [
            {"id": "hub-jk-srinagar", "name": "Srinagar TRC Dal Gate Mobility Point", "lat": 34.0751, "lng": 74.8282, "hub_type": "service_desk", "verification_state": "unknown"},
            {"id": "hub-jk-jammu", "name": "Jammu Tawi Railway Accessible Entrance", "lat": 32.7064, "lng": 74.8806, "hub_type": "transit_hub", "verification_state": "community_reported"},
        ],
    },
    "IN-JH": {
        "capital": "Ranchi",
        "languages": ["hi", "en"],
        "region": "East India",
        "hubs": [
            {"id": "hub-jh-ranchi", "name": "Ranchi Junction Platform-1 Ramp Concourse", "lat": 23.3522, "lng": 85.3347, "hub_type": "transit_hub", "verification_state": "unknown"},
        ],
    },
    "IN-KA": {
        "capital": "Bengaluru",
        "languages": ["kn", "en", "hi", "ta"],
        "region": "South India",
        "corridor_id": "bengaluru-central",
        "hubs": [
            {"id": "hub-ka-cubbon", "name": "Cubbon Park Metro & Civic Atrium Corridor", "lat": 12.9766, "lng": 77.5998, "hub_type": "transit_hub", "verification_state": "verified", "corridor_id": "bengaluru-central"},
            {"id": "hub-ka-majestic", "name": "Kempegowda Majestic Interchange Lift Hub", "lat": 12.9767, "lng": 77.5713, "hub_type": "transit_hub", "verification_state": "verified"},
            {"id": "hub-ka-mysuru", "name": "Mysuru Junction Divyangjan Tactile Wing", "lat": 12.3156, "lng": 76.6458, "hub_type": "transit_hub", "verification_state": "community_reported"},
        ],
    },
    "IN-KL": {
        "capital": "Thiruvananthapuram",
        "languages": ["ml", "en", "ta"],
        "region": "South India",
        "hubs": [
            {"id": "hub-kl-kochi", "name": "Kochi Metro MG Road Inclusive Access Hub", "lat": 9.9835, "lng": 76.2823, "hub_type": "transit_hub", "verification_state": "verified"},
            {"id": "hub-kl-tvm", "name": "Thiruvananthapuram Central Accessible Terminal", "lat": 8.4875, "lng": 76.9525, "hub_type": "transit_hub", "verification_state": "community_reported"},
        ],
    },
    "IN-LA": {
        "capital": "Leh",
        "languages": ["hi", "en"],
        "region": "North India",
        "hubs": [
            {"id": "hub-la-leh", "name": "Leh Main Bazaar Step-Free Medical Post", "lat": 34.1642, "lng": 77.5849, "hub_type": "service_desk", "verification_state": "unknown"},
        ],
    },
    "IN-LD": {
        "capital": "Kavaratti",
        "languages": ["ml", "en"],
        "region": "Islands",
        "hubs": [
            {"id": "hub-ld-kavaratti", "name": "Kavaratti Passenger Embarkation Jetty", "lat": 10.5667, "lng": 72.6417, "hub_type": "transit_stop", "verification_state": "unknown"},
        ],
    },
    "IN-MP": {
        "capital": "Bhopal",
        "languages": ["hi", "en"],
        "region": "Central India",
        "hubs": [
            {"id": "hub-mp-bhopal", "name": "Rani Kamlapati Station Escalator & Divyangjan Desk", "lat": 23.2297, "lng": 77.4384, "hub_type": "transit_hub", "verification_state": "verified"},
            {"id": "hub-mp-indore", "name": "Indore Rajwada & Metro Accessible Hub", "lat": 22.7186, "lng": 75.8557, "hub_type": "service_desk", "verification_state": "community_reported"},
        ],
    },
    "IN-MH": {
        "capital": "Mumbai",
        "languages": ["mr", "hi", "en"],
        "region": "West India",
        "corridor_id": "mumbai-csmt",
        "hubs": [
            {"id": "hub-mh-csmt", "name": "CSMT Aqua Line & Horniman Corridor", "lat": 18.9398, "lng": 72.8355, "hub_type": "transit_hub", "verification_state": "verified", "corridor_id": "mumbai-csmt"},
            {"id": "hub-mh-pune", "name": "Pune District Court Metro Lift Interchange", "lat": 18.5326, "lng": 73.8543, "hub_type": "transit_hub", "verification_state": "verified"},
            {"id": "hub-mh-nagpur", "name": "Nagpur Zero Mile Metro Tactile Hub", "lat": 21.1498, "lng": 79.0806, "hub_type": "transit_hub", "verification_state": "community_reported"},
        ],
    },
    "IN-MN": {
        "capital": "Imphal",
        "languages": ["en", "hi"],
        "region": "North-East India",
        "hubs": [
            {"id": "hub-mn-imphal", "name": "Imphal Kangla Citizen Help Center", "lat": 24.8170, "lng": 93.9368, "hub_type": "service_desk", "verification_state": "unknown"},
        ],
    },
    "IN-ML": {
        "capital": "Shillong",
        "languages": ["en", "hi"],
        "region": "North-East India",
        "hubs": [
            {"id": "hub-ml-shillong", "name": "Shillong Khyndailad Municipal Ramp Hub", "lat": 25.5788, "lng": 91.8933, "hub_type": "service_desk", "verification_state": "unknown"},
        ],
    },
    "IN-MZ": {
        "capital": "Aizawl",
        "languages": ["en", "hi"],
        "region": "North-East India",
        "hubs": [
            {"id": "hub-mz-aizawl", "name": "Aizawl Zarkawt Civic Access Desk", "lat": 23.7307, "lng": 92.7173, "hub_type": "service_desk", "verification_state": "unknown"},
        ],
    },
    "IN-NL": {
        "capital": "Kohima",
        "languages": ["en", "hi"],
        "region": "North-East India",
        "hubs": [
            {"id": "hub-nl-kohima", "name": "Kohima Phoolbari Accessibility Desk", "lat": 25.6751, "lng": 94.1086, "hub_type": "service_desk", "verification_state": "unknown"},
        ],
    },
    "IN-OR": {
        "capital": "Bhubaneswar",
        "languages": ["hi", "en", "bn"],
        "region": "East India",
        "hubs": [
            {"id": "hub-or-bbsr", "name": "Bhubaneswar Master Canteen Step-Free Terminal", "lat": 20.2669, "lng": 85.8436, "hub_type": "transit_hub", "verification_state": "community_reported"},
        ],
    },
    "IN-PY": {
        "capital": "Puducherry",
        "languages": ["ta", "en"],
        "region": "South India",
        "hubs": [
            {"id": "hub-py-whitetown", "name": "Puducherry Beach Promenade Tactile Path", "lat": 11.9338, "lng": 79.8358, "hub_type": "rest_stop", "verification_state": "verified"},
        ],
    },
    "IN-PB": {
        "capital": "Chandigarh / Amritsar",
        "languages": ["pa", "hi", "en"],
        "region": "North India",
        "hubs": [
            {"id": "hub-pb-amritsar", "name": "Amritsar Junction & Golden Corridor Mobility Hub", "lat": 31.6331, "lng": 74.8672, "hub_type": "transit_hub", "verification_state": "community_reported"},
            {"id": "hub-pb-ludhiana", "name": "Ludhiana Civic Railway Entrance", "lat": 30.9120, "lng": 75.8538, "hub_type": "transit_hub", "verification_state": "unknown"},
        ],
    },
    "IN-RJ": {
        "capital": "Jaipur",
        "languages": ["hi", "en"],
        "region": "North India",
        "hubs": [
            {"id": "hub-rj-jaipur", "name": "Jaipur Badi Chaupar Metro Tactile Gate", "lat": 26.9219, "lng": 75.8286, "hub_type": "transit_hub", "verification_state": "verified"},
            {"id": "hub-rj-udaipur", "name": "Udaipur City Civic Mobility Desk", "lat": 24.5761, "lng": 73.6994, "hub_type": "service_desk", "verification_state": "unknown"},
        ],
    },
    "IN-SK": {
        "capital": "Gangtok",
        "languages": ["en", "hi"],
        "region": "North-East India",
        "hubs": [
            {"id": "hub-sk-gangtok", "name": "Gangtok MG Marg Barrier-Free Civic Pedestrian Spine", "lat": 27.3292, "lng": 88.6138, "hub_type": "rest_stop", "verification_state": "verified"},
        ],
    },
    "IN-TN": {
        "capital": "Chennai",
        "languages": ["ta", "en", "hi"],
        "region": "South India",
        "corridor_id": "chennai-central",
        "hubs": [
            {"id": "hub-tn-chennai", "name": "Chennai Central Metro & Civic Ramp Corridor", "lat": 13.0818, "lng": 80.2752, "hub_type": "transit_hub", "verification_state": "verified", "corridor_id": "chennai-central"},
            {"id": "hub-tn-coimbatore", "name": "Coimbatore Junction Platform Ramp Gate", "lat": 10.9968, "lng": 76.9665, "hub_type": "transit_hub", "verification_state": "community_reported"},
            {"id": "hub-tn-madurai", "name": "Madurai East Municipal Accessible Help Center", "lat": 9.9195, "lng": 78.1193, "hub_type": "service_desk", "verification_state": "community_reported"},
        ],
    },
    "IN-TG": {
        "capital": "Hyderabad",
        "languages": ["te", "hi", "en"],
        "region": "South India",
        "hubs": [
            {"id": "hub-tg-hitec", "name": "HITEC City & Ameerpet Metro Lift Interchange", "lat": 17.4375, "lng": 78.4482, "hub_type": "transit_hub", "verification_state": "verified"},
            {"id": "hub-tg-secunderabad", "name": "Secunderabad Junction Bhoiguda Step-Free Concourse", "lat": 17.4337, "lng": 78.5016, "hub_type": "transit_hub", "verification_state": "community_reported"},
        ],
    },
    "IN-TR": {
        "capital": "Agartala",
        "languages": ["bn", "en", "hi"],
        "region": "North-East India",
        "hubs": [
            {"id": "hub-tr-agartala", "name": "Agartala Civic Square & Municipal Office", "lat": 23.8315, "lng": 91.2868, "hub_type": "service_desk", "verification_state": "unknown"},
        ],
    },
    "IN-UP": {
        "capital": "Lucknow",
        "languages": ["hi", "en"],
        "region": "North India",
        "hubs": [
            {"id": "hub-up-lucknow", "name": "Lucknow Hazratganj Metro Lift Concierge", "lat": 26.8491, "lng": 80.9462, "hub_type": "transit_hub", "verification_state": "verified"},
            {"id": "hub-up-varanasi", "name": "Varanasi Cantt Step-Free Pilgrim Wing", "lat": 25.3271, "lng": 82.9873, "hub_type": "transit_hub", "verification_state": "community_reported"},
            {"id": "hub-up-agra", "name": "Agra Taj East Gate Tactile Walkway", "lat": 27.1679, "lng": 78.0558, "hub_type": "rest_stop", "verification_state": "verified"},
        ],
    },
    "IN-UT": {
        "capital": "Dehradun",
        "languages": ["hi", "en"],
        "region": "North India",
        "hubs": [
            {"id": "hub-ut-dehradun", "name": "Dehradun Clock Tower Civic Access Post", "lat": 30.3256, "lng": 78.0437, "hub_type": "service_desk", "verification_state": "unknown"},
        ],
    },
    "IN-WB": {
        "capital": "Kolkata",
        "languages": ["bn", "hi", "en"],
        "region": "East India",
        "hubs": [
            {"id": "hub-wb-esplanade", "name": "Esplanade Metro Interchange & Lift Atrium", "lat": 22.5646, "lng": 88.3515, "hub_type": "transit_hub", "verification_state": "verified"},
            {"id": "hub-wb-howrah", "name": "Howrah New Complex Ramp Concierge", "lat": 22.5839, "lng": 88.3426, "hub_type": "transit_hub", "verification_state": "community_reported"},
        ],
    },
}
