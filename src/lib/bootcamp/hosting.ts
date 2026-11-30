/** Whether this tab is hosting a bootcamp: logging out asks first, as it ends it. */
let hosting = false
export const setHosting = (on: boolean) => {
  hosting = on
}
export const isHosting = () => hosting
