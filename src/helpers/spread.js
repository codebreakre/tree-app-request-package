/** axios.spread((a, b) => ...) turns a callback over arguments into one over an array. */
export default function spread(callback) {
  return arr => callback.apply(null, arr);
}
