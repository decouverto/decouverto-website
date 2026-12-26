// First value of each text of metas.json, editable in the admin.
// In the texts of the home page, {balades}, {commentees} and {chansons} are replaced by the current numbers.
module.exports = {
    short_desc: '',
    books: '',
    long_desc: '',
    app_doc: '',
    documents: '',

    home_intro: 'Une association qui allie culture et randonnée. Apprenez en vous promenant !',
    home_demo_title: 'Écoutez une balade',
    home_demo_text: '315 m de dénivelé. La balade familiale par excellence. Un faible dénivelé, des paysages admirables réguliers.',
    home_demo_walk: 'G12LcJ8',
    home_sign_walks: '{balades} balades',
    home_sign_app: 'audioguide',
    home_sign_books: 'histoire et circuits',
    home_sign_songs: '{chansons} titres',
    home_sign_documents: 'conférences',
    home_sign_podcasts: 'à écouter',
    home_sign_calendar: 'prochaines sorties',
    home_map_title: 'Où voulez-vous marcher ?',
    home_map_text: 'Cliquez sur un repère pour voir la balade et son tracé.',
    home_last_title: 'Dernières balades publiées',
    home_app_title: 'Notre application',
    home_app_text: 'Un audioguide forestier, dont {commentees} balades commentées.',
    home_app_steps: [
        'Téléchargez l’application.',
        'Choisissez une randonnée et téléchargez-la.',
        'Rendez-vous au point de départ, l’application vous y guide.',
        'Appuyez sur « Démarrer la promenade ». Le réseau n’est plus nécessaire.',
        'Écoutez les explications qui apparaissent sur le parcours.'
    ].join('\n'),
    home_app_note: 'L’application est une aide à la randonnée. Elle ne remplace ni une carte, ni une boussole, ni le bon sens, et l’association n’est pas responsable en cas de problème ou d’accident.',
    home_books_title: 'Nos livres',
    home_books_text: 'Ils racontent l’histoire d’un coin de pays et proposent des circuits pour aller la voir sur place.',
    home_shops_title: 'Où les trouver',
    home_songs_title: 'Nos chansons',
    home_songs_text: '{chansons} titres sur l’histoire, les légendes, les fêtes et la biodiversité. Voici les derniers.',
    home_documents_title: 'Nos documents',
    home_documents_text: 'Nous mettons à disposition nos anciennes conférences et divers documents.'
};
