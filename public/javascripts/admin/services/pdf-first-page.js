// The only link with pdf.js, which is loaded by its own module (javascripts/pdf-cover).
// pdfFirstPage(source, silent) takes a File or a URL. It gives { file, pages }, file being the image of the first page.
// It shows why it fails, unless the caller does it (silent).
module.exports = ['$q', 'Upload', 'notie', function ($q, Upload, notie) {
    return function (source, silent) {
        if (!window.decouvertoPdf) {
            if (!silent) notie.alert(3, 'Le module de lecture des PDF n\'est pas chargé : aucune image ne peut être générée.', 5);
            return $q.reject(new Error('pdf-cover is not loaded'));
        }
        return $q.when(window.decouvertoPdf.firstPage(source)).then(function (result) {
            return { file: Upload.rename(result.blob, 'page-1'), pages: result.pages };
        }, function (err) {
            console.error(err);
            if (!silent) notie.alert(3, 'La première page du PDF n\'a pas pu être lue.', 5);
            return $q.reject(err);
        });
    };
}];
