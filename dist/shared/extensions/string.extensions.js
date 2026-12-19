import { TextConvert } from './../../utils/converter/text-convert.js';
String.prototype.toBold = function () {
    return this.split("")
        .map((char) => TextConvert("bold-sans", char))
        .join("")
        .trim();
};
String.prototype.format = function (...args) {
    let result = this.toString();
    for (let i = 0; i < args.length; i++) {
        result = result.replace(/%[sdifoxXc]/, String(args[i]));
    }
    return result;
};
String.prototype.toLower = function () {
    const separator = this.includes("-") ? "-" : " ";
    return this.split(separator)
        .map((word) => word.charAt(0).toLowerCase() + word.slice(1))
        .join(" ")
        .trim();
};
String.prototype.toUpper = function () {
    const separator = this.includes("-") ? "-" : " ";
    return this.split(separator)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ")
        .trim();
};
String.prototype.toTitle = function () {
    return this.toLowerCase()
        .split(" ")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ")
        .trim();
};
