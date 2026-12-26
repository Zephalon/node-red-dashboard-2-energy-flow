module.exports = function (RED) {
  function EnergyFlowNode (config) {
    RED.nodes.createNode(this, config)
    const group = RED.nodes.getNode(config.group)
    if (!group) return this.error('No group configured')

    group.register(this, config, {
      onInput: (msg) => {
        const values = msg.payload
        if (typeof values !== 'object' || values === null || Array.isArray(values)) {
          this.status({ fill: 'red', shape: 'ring', text: 'payload must be an object' })
          return
        }
        this.status({})
        // Kept for browsers that open the page later
        group.getBase().stores.data.save(group.getBase(), this, { payload: values, topic: msg.topic })
      },
    })
  }
  RED.nodes.registerType('ui-energy-flow', EnergyFlowNode)
}
