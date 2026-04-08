local handlers = {}

-- Try to load KOReader Device module for real device info
local Device = nil
pcall(function() Device = require("device") end)

function handlers.read_files(params)
    if not params or not params.files then
        return nil, {code = -32602, message = "Missing 'files' parameter"}
    end
    local results = {}
    for _, file_spec in ipairs(params.files) do
        local path = file_spec.path
        local head = file_spec.head
        local f, err = io.open(path, "r")
        if not f then
            table.insert(results, {path = path, error = "Cannot open file: " .. tostring(err)})
        else
            if head then
                local lines = {}
                local count = 0
                for line in f:lines() do
                    count = count + 1
                    if count > head then break end
                    table.insert(lines, line)
                end
                table.insert(results, {path = path, content = table.concat(lines, "\n")})
            else
                local content = f:read("*a")
                table.insert(results, {path = path, content = content})
            end
            f:close()
        end
    end
    return results
end

function handlers.run_command(params)
    if not params or not params.command then
        return nil, {code = -32602, message = "Missing 'command' parameter"}
    end
    local cmd = params.command
    -- Append exit code capture
    local full_cmd = cmd .. " 2>&1; echo \"\n__EXIT_CODE__:$?\""
    local handle = io.popen(full_cmd)
    if not handle then
        return nil, {code = -32603, message = "Failed to execute command"}
    end
    local output = handle:read("*a")
    handle:close()
    -- Parse exit code from output
    local exit_code = 0
    local stdout = output
    local code_match = output:match("__EXIT_CODE__:(%d+)%s*$")
    if code_match then
        exit_code = tonumber(code_match)
        stdout = output:gsub("\n?__EXIT_CODE__:%d+%s*$", "")
    end
    return {stdout = stdout, exit_code = exit_code}
end

function handlers.device_status(params)
    if Device then
        -- Running inside KOReader
        local status = {
            model = Device.model or "unknown",
            has_wifi = Device:hasWifiToggle() or false,
            screen_width = Device.screen:getWidth(),
            screen_height = Device.screen:getHeight(),
            is_kindle = Device:isKindle() or false,
            is_kobo = Device:isKobo() or false,
        }
        if Device.powerd then
            status.battery_level = Device.powerd:getCapacity()
            status.is_charging = Device.powerd:isCharging()
        end
        return status
    else
        -- Standalone mode - return mock data
        return {
            model = "standalone-test",
            has_wifi = false,
            screen_width = 0,
            screen_height = 0,
            is_kindle = false,
            is_kobo = false,
            battery_level = -1,
            is_charging = false,
            mode = "standalone",
        }
    end
end

function handlers.list_tools(params)
    return {
        {name = "read_files", description = "Read files from disk"},
        {name = "run_command", description = "Execute shell command"},
        {name = "device_status", description = "Get device info"},
        {name = "list_tools", description = "List available tools"},
    }
end

local dispatch_table = {
    read_files = handlers.read_files,
    run_command = handlers.run_command,
    device_status = handlers.device_status,
    list_tools = handlers.list_tools,
}

function handlers.dispatch(method, params)
    local fn = dispatch_table[method]
    if not fn then
        return nil, {code = -32601, message = "Method not found: " .. tostring(method)}
    end
    local ok, result_or_err, rpc_error = pcall(fn, params)
    if not ok then
        return nil, {code = -32603, message = "Internal error: " .. tostring(result_or_err)}
    end
    return result_or_err, rpc_error
end

return handlers
