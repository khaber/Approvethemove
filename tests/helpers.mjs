// Runs in the page. The FAQ lets only one answer be open at a time (they share a
// name), so ungroup them first, or all but the last stay hidden and unchecked.
export const openEveryAnswer = () => {
  document.querySelectorAll('details').forEach((item) => {
    item.removeAttribute('name');
    item.open = true;
  });
};
