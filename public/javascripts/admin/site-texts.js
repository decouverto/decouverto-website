// The texts of the site, as the admin shows them. Their first values are in libs/metas-defaults.js
//   type     "lines" for a long text, "html" for a formatted one, "walk" to choose a walk. Otherwise, a single line
//   numbers  offers to write the number of walks or of songs, which then stays up to date
module.exports = {
    // In the order of the page
    home: [
        { name: 'Haut de la page', texts: [
            { id: 'home_intro', name: 'Introduction, sous le nom du site', type: 'lines' }
        ] },
        { name: 'Balade à écouter', texts: [
            { id: 'home_demo_title', name: 'Titre' },
            { id: 'home_demo_text', name: 'Texte', type: 'lines' },
            { id: 'home_demo_walk', name: 'Balade ouverte par le bouton', type: 'walk', note: 'Seul le bouton change. Les enregistrements, les photos et le relief restent les mêmes.' }
        ] },
        { name: 'Panneau indicateur', note: 'Les petits textes, à droite sur chaque flèche.', texts: [
            { id: 'home_sign_walks', name: 'Randonnées', numbers: true },
            { id: 'home_sign_app', name: 'Application' },
            { id: 'home_sign_books', name: 'Livres' },
            { id: 'home_sign_songs', name: 'Chansons', numbers: true },
            { id: 'home_sign_documents', name: 'Documents' },
            { id: 'home_sign_podcasts', name: 'Podcasts' },
            { id: 'home_sign_calendar', name: 'Calendrier' }
        ] },
        { name: 'Carte', texts: [
            { id: 'home_map_title', name: 'Titre' },
            { id: 'home_map_text', name: 'Texte', type: 'lines' }
        ] },
        { name: 'Dernières balades', texts: [
            { id: 'home_last_title', name: 'Titre' }
        ] },
        { name: 'Application', texts: [
            { id: 'home_app_title', name: 'Titre' },
            { id: 'home_app_text', name: 'Texte', type: 'lines', numbers: true },
            { id: 'home_app_steps', name: 'Étapes', type: 'lines', note: 'Une étape par ligne. Les numéros s\'ajoutent tout seuls.' },
            { id: 'home_app_note', name: 'Avertissement', type: 'lines' }
        ] },
        { name: 'Livres et points de vente', texts: [
            { id: 'home_books_title', name: 'Titre des livres' },
            { id: 'home_books_text', name: 'Texte', type: 'lines' },
            { id: 'home_shops_title', name: 'Titre des points de vente' }
        ] },
        { name: 'Chansons', texts: [
            { id: 'home_songs_title', name: 'Titre' },
            { id: 'home_songs_text', name: 'Texte', type: 'lines', numbers: true }
        ] },
        { name: 'Documents', texts: [
            { id: 'home_documents_title', name: 'Titre' },
            { id: 'home_documents_text', name: 'Texte', type: 'lines' }
        ] }
    ],
    google: { id: 'short_desc', name: 'Google et réseaux sociaux', type: 'lines' },
    pages: [
        { id: 'books', name: 'Page « Livres »', note: 'Le texte en haut de la page, avant les livres.', type: 'html', url: '/livres/' },
        { id: 'documents', name: 'Page « Documents »', note: 'Le texte en haut de la page, avant les documents.', type: 'html', url: '/documents/' },
        { id: 'app_doc', name: 'Page « Aide à l\'installation »', note: 'Le texte qui explique comment utiliser l\'application.', type: 'html', url: '/documentation-installation/' }
    ],
    // Written {balades}, {commentees} and {chansons} in the texts: see libs/home-page.js
    numbers: [
        { code: '{balades}', name: 'balades' },
        { code: '{commentees}', name: 'balades commentées' },
        { code: '{chansons}', name: 'chansons' }
    ]
};
