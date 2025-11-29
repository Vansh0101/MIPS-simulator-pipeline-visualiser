
let registers = new Array(8).fill(0);
let memory = new Array(256).fill(0);

let program = [];
let PC = 0;
let running = false;

let pipeline = [];
let cycle = 0;

let stage = {
    IF: null,
    ID: null,
    EX: null,
    MEM: null,
    WB: null
};

const BUBBLE = { instr: "---", op: "STALL", dst: null, src1: null, src2: null };


function reg(r) { return parseInt(r.replace("R", "")); }


function parseInstr(line) {
    let parts = line.replace(/,/g, "").split(" ");
    let op = parts[0].toUpperCase();

    if (op === "SET")
        return { instr: line, op, dst: reg(parts[1]), src1: null, src2: null };

    if (op === "LOAD")
        return { instr: line, op, dst: reg(parts[1]), src1: null, src2: null };

    if (op === "STORE")
        return { instr: line, op, dst: null, src1: reg(parts[1]), src2: null };

    if (["ADD", "SUB", "MUL", "DIV", "AND", "OR"].includes(op))
        return { instr: line, op, dst: reg(parts[1]), src1: reg(parts[2]), src2: reg(parts[3]) };

    if (op === "JUMP")
        return { instr: line, op, dst: null, src1: null, src2: null };

    return { instr: line, op, dst: null, src1: null, src2: null };
}


function hasHazard(incoming) {
    if (!incoming) return false;

    // check EX stage
    if (stage.EX && stage.EX.dst !== null) {
        if (incoming.src1 === stage.EX.dst || incoming.src2 === stage.EX.dst)
            return true;
    }

    // check MEM stage
    if (stage.MEM && stage.MEM.dst !== null) {
        if (incoming.src1 === stage.MEM.dst || incoming.src2 === stage.MEM.dst)
            return true;
    }

    return false;
}

function advancePipeline() {
    stage.WB = stage.MEM;
    stage.MEM = stage.EX;
    stage.EX = stage.ID;
    stage.ID = stage.IF;
    stage.IF = null;
}

function executeWB(stg) {
    if (!stg || stg.op === "STALL") return;

    let parts = stg.instr.replace(/,/g, "").split(" ");
    let instr = stg.op;

    if (instr === "SET")
        registers[reg(parts[1])] = parseInt(parts[2]);

    else if (instr === "ADD")
        registers[reg(parts[1])] = registers[reg(parts[2])] + registers[reg(parts[3])];

    else if (instr === "SUB")
        registers[reg(parts[1])] = registers[reg(parts[2])] - registers[reg(parts[3])];

    else if (instr === "MUL")
        registers[reg(parts[1])] = registers[reg(parts[2])] * registers[reg(parts[3])];

    else if (instr === "DIV") {
        let d = registers[reg(parts[3])];
        registers[reg(parts[1])] = d === 0 ? 0 : Math.floor(registers[reg(parts[2])] / d);
    }

    else if (instr === "AND")
        registers[reg(parts[1])] = registers[reg(parts[2])] & registers[reg(parts[3])];

    else if (instr === "OR")
        registers[reg(parts[1])] = registers[reg(parts[2])] | registers[reg(parts[3])];

    else if (instr === "LOAD")
        registers[reg(parts[1])] = memory[parseInt(parts[2])];

    else if (instr === "STORE")
        memory[parseInt(parts[2])] = registers[reg(parts[1])];

    else if (instr === "JUMP")
        PC = parseInt(parts[1]);
}


function step() {

    if (PC >= program.length && !stage.IF && !stage.ID && !stage.EX && !stage.MEM) {
        running = false;
        alert("Program finished.");
        return;
    }

    let incoming = null;

    if (PC < program.length)
        incoming = parseInstr(program[PC]);

 
    if (hasHazard(incoming)) {


        stage.IF = null;
        stage.ID = BUBBLE;

        pipeline.push({
            IF: "",
            ID: "STALL",
            EX: stage.EX ? stage.EX.instr : "",
            MEM: stage.MEM ? stage.MEM.instr : "",
            WB: stage.WB ? stage.WB.instr : ""
        });

        advancePipeline();
        cycle++;
        updateUI();
        return;
    }

 
    if (PC < program.length)
        stage.IF = incoming;


    pipeline.push({
        IF: stage.IF ? stage.IF.instr : "",
        ID: stage.ID ? stage.ID.instr : "",
        EX: stage.EX ? stage.EX.instr : "",
        MEM: stage.MEM ? stage.MEM.instr : "",
        WB: stage.WB ? stage.WB.instr : ""
    });


    executeWB(stage.WB);

    
    if (incoming && incoming.op !== "JUMP")
        PC++;

    advancePipeline();
    cycle++;
    updateUI();
}


async function run() {
    running = true;
    while (running && (PC < program.length || stage.IF || stage.ID || stage.EX || stage.MEM)) {
        step();
        await new Promise(r => setTimeout(r, 700));
    }
}


function loadProgram() {
    let text = document.getElementById("code").value;
    program = text.split("\n").map(x => x.trim()).filter(x => x);

    PC = 0;
    registers.fill(0);
    memory.fill(0);

    pipeline = [];
    cycle = 0;

    stage = { IF: null, ID: null, EX: null, MEM: null, WB: null };

    updateUI();
}


function updateUI() {

    // registers
    let regHTML = "<tr><th>Register</th><th>Value</th></tr>";
    for (let i = 0; i < 8; i++)
        regHTML += `<tr><td>R${i}</td><td>${registers[i]}</td></tr>`;
    document.getElementById("regTable").innerHTML = regHTML;

    // memory
    let memHTML = "<tr><th>Address</th><th>Value</th></tr>";
    for (let i = 0; i < 64; i++)
        memHTML += `<tr><td>${i}</td><td>${memory[i]}</td></tr>`;
    document.getElementById("memTable").innerHTML = memHTML;

    // program
    let progHTML = "";
    for (let i = 0; i < program.length; i++) {
        let cls = i === PC ? "highlight" : "";
        progHTML += `<div class="${cls}">${i}: ${program[i]}</div>`;
    }
    document.getElementById("programView").innerHTML = progHTML;

    // pipeline
    drawPipeline();
}

function drawPipeline() {
    let html = `<tr><th>Cycle</th><th>IF</th><th>ID</th><th>EX</th><th>MEM</th><th>WB</th></tr>`;

    pipeline.forEach((row, i) => {
        html += `<tr>
            <td>${i}</td>
            <td>${row.IF}</td>
            <td>${row.ID}</td>
            <td>${row.EX}</td>
            <td>${row.MEM}</td>
            <td>${row.WB}</td>
        </tr>`;
    });

    document.getElementById("pipelineTable").innerHTML = html;
}


loadProgram();