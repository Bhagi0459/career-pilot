// Update apiUrl to the deployed Render backend URL before/after each production deploy.
export const environment = {
  production: true,
  apiUrl: 'https://careerpilot-api-ty6d.onrender.com/api',
  /** Public id from Google Cloud; must match Google:ClientId on the API. Empty hides the Google button. */
  googleClientId: '545833370263-920bk40g3l81bhq12svtkppng3dr44hm.apps.googleusercontent.com'
};
