// The offline tour has no owner role or media write access.
export default {
  decode() {
    throw new Error('Not available in the tour');
  },
};
