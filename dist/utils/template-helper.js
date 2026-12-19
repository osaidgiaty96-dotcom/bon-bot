export function processTemplate(text, variables) {
    let processed = text;
    if (variables.prefix) {
        processed = processed.replace(/{prefix}/g, variables.prefix);
    }
    if (variables.command?.name) {
        processed = processed.replace(/{command\.name}/g, variables.command.name);
    }
    if (variables.command?.alias && variables.command.alias.length > 0) {
        processed = processed.replace(/{command\.alias}/g, variables.command.alias[0]);
    }
    if (variables.botName) {
        processed = processed.replace(/{botName}/g, variables.botName);
    }
    if (variables.pushName) {
        processed = processed.replace(/{pushName}/g, variables.pushName);
    }
    Object.keys(variables).forEach(key => {
        if (!['prefix', 'command', 'botName', 'pushName', 'context'].includes(key)) {
            const regex = new RegExp(`{${key}}`, 'g');
            processed = processed.replace(regex, String(variables[key] || ''));
        }
    });
    return processed;
}
export function formatExample(example, variables) {
    return processTemplate(example, variables);
}
