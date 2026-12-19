import { logger } from "../../../core/logger/logger.service.js";
import util from "util";
import { exec } from "child_process";
export class EvalExecHandler {
    static async handle(Chisato, context, message) {
        if (context.body && context.body.startsWith(">> ") && context.isTeam) {
            await this.handleEval(Chisato, context, message);
            return true;
        }
        if (context.body && context.body.startsWith("$ ") && context.isTeam) {
            await this.handleExec(Chisato, context, message);
            return true;
        }
        return false;
    }
    static async handleEval(Chisato, context, message) {
        const code = context.arg;
        try {
            const { from, sender, args, arg, query, body, isGroup, isOwner, isTeam, botNumber, botName, prefix } = context;
            const result = await eval("(async() => {" + code + "})()");
            await Chisato.sendText(context.from, util.inspect(result, false), message);
            logger.eval(code.replace(/\n/g, " ").slice(0, 50));
        }
        catch (error) {
            await Chisato.sendText(context.from, util.inspect(error, true), message);
            logger.error(`Eval error: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    static async handleExec(Chisato, context, message) {
        const command = context.arg;
        try {
            const result = await new Promise((resolve, reject) => {
                exec(command, { windowsHide: true }, (err, stdout, stderr) => {
                    if (err)
                        return reject(err);
                    resolve(stdout || stderr);
                });
            });
            await Chisato.sendText(context.from, util.inspect(result, true), message);
            logger.exec(command.replace(/\n/g, " ").slice(0, 50));
        }
        catch (error) {
            await Chisato.sendText(context.from, util.inspect(error, true), message);
            logger.error(`Exec error: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
}
