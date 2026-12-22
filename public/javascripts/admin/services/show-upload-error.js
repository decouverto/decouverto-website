// Shows why the server refused a form
module.exports = ['notie', function (notie) {
    var messages = {
        409: 'Cet identifiant est déjà utilisé : veuillez en choisir un autre.',
        413: 'Le fichier est trop volumineux (100 Mo au maximum).'
    };
    return function (status) {
        notie.alert(3, messages[status] || 'Une erreur a eu lieu lors de l\'envoi.', 5);
    };
}];
