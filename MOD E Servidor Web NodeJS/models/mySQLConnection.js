const mysql = require('mysql2')

class Connection {
    constructor(rhost, ruser, rpassword, rdatabase, rport) {
        this.pool = mysql.createPool({
            host: rhost,
            user: ruser,
            password: rpassword,
            database: rdatabase,
            port: rport,
            waitForConnections: true,
            connectionLimit: 10,
            queueLimit: 0
        })

    }

    async getConnection() {
        return this.pool.getConnection();
    }

}
module.exports = Connection;
