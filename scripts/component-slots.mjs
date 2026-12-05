// Slots a component renders through Astro.slots.render("name"), read from the parsed frontmatter, so comments and
// strings that merely mention a call never count. Only literal names (quoted or a static template) are slots.
import ts from "typescript";

export function renderedSlots(file) {
  const names = [];
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "render") {
      const slots = node.expression.expression;
      const [arg] = node.arguments;
      if (
        ts.isPropertyAccessExpression(slots) &&
        slots.name.text === "slots" &&
        ts.isIdentifier(slots.expression) &&
        slots.expression.text === "Astro" &&
        arg &&
        (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) &&
        /^[\w-]+$/.test(arg.text)
      )
        names.push(arg.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return names;
}
